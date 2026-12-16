// Builds and connects the parts of Hatstand. Electron and the server both use it, so a method behaves the same in both.
// What depends on where Hatstand runs arrives as ports, and nothing here knows which one it is.
import { homedir } from 'node:os';
import type { HatstandApi } from '@hatstand/contract/api';
import { AgentSignIn, checkAgent } from './core/agent-status';
import { BacklogChat } from './core/backlog-chat';
import { DescriptionSuggester } from './core/description-suggestion';
import { assertOutsideGit, dataPaths } from './core/paths';
import { ReviewMonitor } from './core/review-monitor';
import { SecretStore, type SecretCipher } from './core/secrets';
import { SessionManager } from './core/sessions';
import { probeShellTools } from './core/shell';
import { shouldStayAwake, StayAwake, type SleepBlocker } from './core/stay-awake';
import { Store } from './core/store';
import { combineHandlers, createServices, type Emit, type ServiceContext } from './services';
import { createDesktopActions, type DesktopPort } from './services/desktop-actions';
import { createRepoProtection } from './services/guard';
import type { NewTaskWindows } from './services/new-task-drafts';
import type { InstalledApp } from './services/release';
import { prepareWorkspace } from './services/startup';

export { resolveHome } from './core/paths';
export { canEncryptSafely, type SecretCipher } from './core/secrets';
export type { Emit } from './services';
export type { DesktopPort } from './services/desktop-actions';
export type { NewTaskWindows } from './services/new-task-drafts';

export type Notice = { title: string; body: string; taskId?: string };

export type HatstandPorts = {
  home: string;
  cipher: SecretCipher;
  emit: Emit;
  notify(notice: Notice): void;
  trash: ServiceContext['trash'];
  fetch: typeof fetch;
  sleepBlocker: SleepBlocker;
  windows: NewTaskWindows;
  desktop: DesktopPort;
  installedApp: InstalledApp;
};

export type Hatstand = {
  api: HatstandApi;
  liveSessions(): number;
  refreshProtection(): void;
  /** Stops what runs by itself: the reviews, the sign-ins and the one-question runs. */
  stopBackground(): void;
  stopSessions(): void;
};

export async function createHatstand(ports: HatstandPorts): Promise<Hatstand> {
  const { emit, notify } = ports;
  assertOutsideGit(ports.home);
  const paths = dataPaths(ports.home);
  const store = new Store(paths);
  const secrets = new SecretStore(paths, ports.cipher);
  const tools = await probeShellTools();
  const ctx: ServiceContext = { store, paths, secrets, tools, emit, userHome: homedir(), fetch: ports.fetch, trash: ports.trash };
  const protection = createRepoProtection(ctx);
  prepareWorkspace(ctx, { protection });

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
  }, protection);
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
  const suggester = new DescriptionSuggester(paths, store, tools.path);
  const backlogChat = new BacklogChat(paths, store, tools.path);

  const { windows, installedApp } = ports;
  const services = createServices(ctx, { protection, sessions, signIn, checkAgent, reviews, suggester, backlogChat, stayAwake, applyStayAwake, windows, installedApp });

  return {
    api: combineHandlers(services, createDesktopActions(ctx, ports.desktop)),
    liveSessions: () => sessions.liveCount(),
    refreshProtection: () => protection.refreshAllFingerprints(),
    stopBackground: () => {
      reviews.stop();
      signIn.stopAll();
      suggester.stopAll();
      backlogChat.stopAll();
    },
    stopSessions: () => sessions.stopAll(),
  };
}
