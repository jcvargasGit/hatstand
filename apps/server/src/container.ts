// Builds and connects the parts of Hatstand. Electron and the server both use it, so a method behaves the same in both.
// What depends on where Hatstand runs arrives as ports, and nothing here knows which one it is.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import type { HatstandApi } from '@hatstand/contract/api';
import { CHAT_TIMEOUT_MS } from '@hatstand/contract/backlog-chat';
import { AgentSignIn, checkAgent } from './core/agent-status';
import { execFileRunner, limitRuns } from './core/agent-run';
import { BacklogChat } from './core/backlog-chat';
import { DescriptionSuggester, runWithExecFile } from './core/description-suggestion';
import type { DraftKeeper } from './core/draft-files';
import { Lanes } from './core/lanes';
import { assertOutsideGit, dataPaths } from './core/paths';
import { ReviewMonitor } from './core/review-monitor';
import { cipherVault, SecretStore, type SecretCipher, type SecretVault } from './core/secrets';
import { SessionManager } from './core/sessions';
import { probeShellTools, type ShellTools } from './core/shell';
import { shouldStayAwake, StayAwake, type SleepBlocker } from './core/stay-awake';
import { Store } from './core/store';
import { combineHandlers, createServices, type Callers, type Emit, type ServiceContext } from './services';
import { ONE_PERSON } from './services/context';
import { createDesktopActions, type DesktopPort } from './services/desktop-actions';
import { createComputerService } from './services/computer';
import { readFeatures } from './platform/features';
import { createDeviceService, NO_DEVICES, type DevicePort } from './services/devices';
import { createRepoProtection } from './services/guard';
import { createKeyProtectionService, KEYCHAIN_OF_THE_APP, type KeyProtectionPort } from './services/key-protection';
import type { NewTaskWindows } from './services/new-task-drafts';
import type { InstalledApp } from './services/release';
import { prepareWorkspace } from './services/startup';
import { listPlaybooks } from './core/playbooks';
import type { Exists } from './transport/missing';

export { takeFolder } from './core/folder-lock';
export { resolveHome } from './core/paths';
export { canEncryptSafely, type SecretCipher } from './core/secrets';
export type { Emit } from './services';
export type { DesktopPort } from './services/desktop-actions';
export type { NewTaskWindows } from './services/new-task-drafts';

const QUESTIONS_AT_ONCE = 2;

export type Notice = { title: string; body: string; taskId?: string };

export type HatstandPorts = {
  home: string;
  /** How the keys are kept: sealed by the keychain through Electron, or by the server. */
  keys: { cipher: SecretCipher } | { vault: SecretVault; protection: KeyProtectionPort; onOpen(listener: () => void): void };
  emit: Emit;
  notify(notice: Notice): void;
  trash: ServiceContext['trash'];
  fetch: typeof fetch;
  /** The path and the Node of the shell of the person. Without it, Hatstand asks the shell. */
  tools?: ShellTools;
  sleepBlocker: SleepBlocker;
  windows: NewTaskWindows;
  /** Where the tasks being written in a tab of their own are kept. Without it, in memory. */
  drafts?: DraftKeeper;
  desktop: DesktopPort;
  installedApp: InstalledApp;
  /** Only the server has devices. */
  devices?: DevicePort;
  /** The home folder of the person, where ~ points. A test passes a throwaway one. */
  userHome?: string;
  /** Leaves alone everything outside the data folder. */
  safeMode?: boolean;
  callers?: Callers;
};

export type Hatstand = {
  api: HatstandApi;
  exists: Exists;
  liveSessions(): number;
  refreshProtection(): void;
  /** Stops what runs by itself: the reviews, the sign-ins and the one-question runs. */
  stopBackground(): void;
  stopSessions(): void;
  /** Lets the computer sleep again. */
  letSleep(): void;
};

export async function createHatstand(ports: HatstandPorts): Promise<Hatstand> {
  const { emit, notify } = ports;
  assertOutsideGit(ports.home);
  const paths = dataPaths(ports.home);
  const store = new Store(paths);
  const secrets = new SecretStore(paths, 'cipher' in ports.keys ? cipherVault(paths, ports.keys.cipher) : ports.keys.vault);
  const tools = ports.tools ?? (await probeShellTools());
  const ctx: ServiceContext = { store, paths, secrets, tools, emit, userHome: ports.userHome ?? homedir(), fetch: ports.fetch, trash: ports.trash, safeMode: ports.safeMode ?? false, lanes: new Lanes(), callers: ports.callers ?? ONE_PERSON };
  const protection = createRepoProtection(ctx);
  prepareWorkspace(ctx, { protection });
  if ('vault' in ports.keys) {
    ports.keys.onOpen(() => {
      protection.refreshAllFingerprints();
      emit('state-changed', null);
    });
  }

  const stayAwake = new StayAwake(ports.sleepBlocker);
  const applyStayAwake = () => stayAwake.apply(shouldStayAwake(store.readPreferences().stayAwake, sessions.liveCount()));

  const sessions = new SessionManager(paths, store, secrets, tools.path, {
    onData: (sessionId, data, end) => emit('session-data', { sessionId, data, end }),
    onChange: () => {
      applyStayAwake();
      emit('state-changed', null);
    },
    onNeedsInput: (session) => {
      const task = store.findTask(session.taskId);
      notify({ title: 'A session is waiting for you', body: task.title, taskId: task.id });
    },
  }, protection, ctx.lanes);
  applyStayAwake();

  const reviews = new ReviewMonitor({
    store,
    secrets,
    path: tools.path,
    fetcher: ports.fetch,
    onChange: () => emit('state-changed', null),
    onNews: (task, message) => notify({ title: message, body: task.title, taskId: task.id }),
  });
  reviews.start();

  const signIn = new AgentSignIn(tools.path, {
    onData: (sessionId, data, end) => emit('session-data', { sessionId, data, end }),
    onExit: () => emit('state-changed', null),
  });
  const atMostTwo = limitRuns(QUESTIONS_AT_ONCE);
  const suggester = new DescriptionSuggester(paths, store, tools.path, atMostTwo(runWithExecFile));
  const backlogChat = new BacklogChat(paths, store, tools.path, atMostTwo(execFileRunner(CHAT_TIMEOUT_MS)));

  // Looks for the file, because reading every task of every client for each call would be slow.
  const clientOfTask = (taskId: string): string | undefined =>
    existsSync(paths.companiesDir) ? readdirSync(paths.companiesDir).find((companyId) => existsSync(paths.taskFile(companyId, taskId))) : undefined;

  const { windows, installedApp } = ports;
  const services = createServices(ctx, { protection, sessions, signIn, checkAgent, reviews, suggester, backlogChat, stayAwake, applyStayAwake, windows, installedApp, drafts: ports.drafts });

  return {
    api: combineHandlers(services, createDesktopActions(ctx, ports.desktop), createDeviceService(ports.devices ?? NO_DEVICES), createKeyProtectionService('vault' in ports.keys ? ports.keys.protection : KEYCHAIN_OF_THE_APP), createComputerService(() => readFeatures({ tools, safeMode: ctx.safeMode }))),
    exists: {
      client: (companyId) => existsSync(paths.companyFile(companyId)),
      task: (taskId) => clientOfTask(taskId) !== undefined,
      session: (sessionId) => signIn.has(sessionId) || existsSync(paths.sessionFile(sessionId)),
      guide: (playbookId, { companyId, taskId }) => {
        const owner = companyId ?? (taskId === undefined ? undefined : clientOfTask(taskId));
        return owner !== undefined && listPlaybooks(paths, owner).playbooks.some((playbook) => playbook.id === playbookId);
      },
    },
    liveSessions: () => sessions.liveCount(),
    refreshProtection: () => protection.refreshAllFingerprints(),
    stopBackground: () => {
      reviews.stop();
      signIn.stopAll();
      suggester.stopAll();
      backlogChat.stopAll();
    },
    stopSessions: () => sessions.stopAll(),
    letSleep: () => stayAwake.apply(false),
  };
}
