// Starts and stops the server: the parts of Hatstand, and the two doors to them.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Settings } from './config';
import { createHatstand, type HatstandPorts } from './container';
import { takeFolder } from './core/folder-lock';
import { assertOutsideGit, dataPaths } from './core/paths';
import { isLocalOrigin } from './config';
import { requireBackup } from './core/backup';
import { draftFiles } from './core/draft-files';
import { probeShellTools } from './core/shell';
import { createLog } from './log';
import { serverPorts } from './platform/ports';
import { removeRunInfo, writeRunInfo } from './run-info';
import { createAccess, TERMINAL } from './security/access';
import { Devices } from './security/devices';
import { createOrigins } from './security/origins';
import { currentCaller } from './transport/caller';
import { createDispatch, type Dispatch } from './transport/dispatch';
import { clientKeys, hasSealedKeys } from './security/client-keys';
import { Keyring } from './security/keyring';
import { systemKeychain, type Keychain } from './platform/keychain';
import { createHttp } from './transport/http';
import { createHub } from './transport/hub';
import { openLocalDoor } from './transport/local-door';
import { acceptSockets } from './transport/socket';
import { loadWebApp } from './transport/web-app';

const HOUR_MS = 60 * 60 * 1000;
const WEB_ROOT = join(__dirname, '../../web/dist');
const packageVersion = (JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8')) as { version: string }).version;

export type ServerOptions = {
  settings: Settings;
  userHome: string;
  log?: (line: string) => void;
  /** Takes the place of what is outside, in the sandbox and in the tests. */
  ports?: Partial<HatstandPorts>;
  /** Gives the place of the keychain for each use. */
  keychain?: (use?: string) => Keychain;
  webRoot?: string;
  pingMs?: number;
};

export type RunningServer = {
  url: string;
  /** A link that pairs a new device, once. */
  pairingLink(appWindow?: boolean): string;
  /** If the window of its own was paired before, or else any other device. */
  hasDevices(appWindow: boolean): boolean;
  /** How many pages are connected. */
  connections(): number;
  close(): Promise<void>;
};

export async function startServer({ settings, userHome, log: write = console.log, ports, keychain = (use) => systemKeychain(settings.home, use), webRoot = WEB_ROOT, pingMs }: ServerOptions): Promise<RunningServer> {
  const { home } = settings;
  assertOutsideGit(home);
  if (settings.realData) requireBackup(home);
  const letGo = takeFolder(home);
  const undo: (() => void)[] = [];
  try {
    const log = createLog(write);
    const devices = new Devices(join(home, 'server', 'devices.json'));
    const hub = createHub({ onAlive: (deviceId) => devices.noteUse(deviceId), pingMs });
    undo.push(() => hub.closeAll());
    let origins = createOrigins(settings.port, settings.origins);
    const access = createAccess({
      devices,
      pairingAddress: () => settings.origins.find((origin) => !isLocalOrigin(origin)) ?? origins.main,
      currentDevice: () => currentCaller()?.deviceId,
      onRemoved: (deviceId) => hub.closeDevice(deviceId),
    });
    /** Now and every hour. */
    const cleanUp = (remove: () => void) => {
      remove();
      const timer = setInterval(remove, HOUR_MS);
      timer.unref();
      undo.push(() => clearInterval(timer));
    };
    cleanUp(() => devices.removeUnused());

    const paths = dataPaths(home);
    const keyring = new Keyring({ file: join(home, 'server', 'key.json'), keychain: keychain(), keychainTrial: keychain('-trial'), keyFile: settings.keyFile, hasSealedKeys: () => hasSealedKeys(paths) });
    await keyring.start();

    const drafts = draftFiles(join(home, 'server', 'new-task-drafts'));
    cleanUp(() => drafts.removeOld());

    const tools = ports?.tools ?? (await probeShellTools());
    const hatstand = await createHatstand({
      ...serverPorts(tools),
      drafts,
      userHome,
      home,
      emit: hub.emit,
      notify: (notice) => hub.emit('notification', { id: randomUUID(), ...notice }),
      devices: access.port,
      keys: {
        vault: clientKeys(paths, keyring, () => currentCaller()?.deviceId === TERMINAL && currentCaller()?.method === 'setSecret'),
        protection: { status: () => keyring.status(), unlock: (passphrase) => keyring.unlock(passphrase), choose: (protection, passphrase) => keyring.choose(protection, passphrase) },
        onOpen: (listener) => keyring.onOpen(listener),
      },
      safeMode: settings.safeMode,
      callers: { device: () => currentCaller()?.deviceId, page: () => currentCaller()?.connectionId, isConnected: hub.isConnected },
      ...ports,
    });
    undo.push(() => {
      hatstand.stopBackground();
      hatstand.stopSessions();
      hatstand.letSleep();
    });

    let closing: Promise<void> | null = null;
    const answer = createDispatch({ api: hatstand.api, exists: hatstand.exists, onWrite: () => hub.emit('state-changed', null), log: log.call, logBug: log.bug });
    // Nothing new starts while the server closes, because the next one may already be waiting for the folder.
    const dispatch: Dispatch = async (...call) => (closing ? { ok: false, error: { code: 'REFUSED', message: 'Hatstand is closing.' } } : answer(...call));
    const webApp = loadWebApp(webRoot);
    const http = createHttp({ origins: () => origins, access, dispatch, webApp });
    acceptSockets(http.server, { origins: () => origins, access, dispatch, hub, version: `${packageVersion}+${webApp.version}` });
    await http.listen({ host: settings.host, port: settings.port });
    const { port } = http.server.address() as AddressInfo;
    origins = createOrigins(port, settings.origins);
    undo.push(await openLocalDoor(http.server, settings.host, port));
    writeRunInfo(home, { pid: process.pid, port, url: origins.main, token: access.terminalToken });
    undo.push(() => removeRunInfo(home));

    const close = async () => {
      const closed = http.close();
      for (const step of undo.toReversed()) step();
      await closed;
      letGo();
    };
    return { url: origins.main, pairingLink: (appWindow) => access.port.invite(appWindow).link, hasDevices: (appWindow) => devices.list().some((device) => (device.appWindow ?? false) === appWindow), connections: hub.count, close: () => (closing ??= close()) };
  } catch (error) {
    for (const step of undo.toReversed()) step();
    letGo();
    throw error;
  }
}
