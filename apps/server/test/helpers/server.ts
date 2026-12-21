// A server in this process, on a free port and a throwaway folder, with no network, keychain or trash of the real computer.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import type { HatstandApi, HatstandEvents } from '@hatstand/contract/api';
import type { Answer, ServerMessage } from '@hatstand/contract/protocol';
import type { Settings } from '../../src/config';
import type { HatstandPorts } from '../../src/container';
import { systemDesktop } from '../../src/platform/system-apps';
import type { Keychain } from '../../src/platform/keychain';
import { readRunInfo } from '../../src/run-info';
import { startServer, type RunningServer, type ServerOptions } from '../../src/start';
import { makeHome, type TestHome } from './home';
import { noNetwork } from './services';

export type Method = keyof HatstandApi;
export type Device = { token: string; deviceId: string };

export type TestServer = RunningServer & {
  home: TestHome;
  userHome: string;
  logs: string[];
  /** The token of the terminal. */
  token: string;
  call(method: string, args?: unknown, token?: string): Promise<Answer>;
  /** The result of a call that must work. */
  ask<T = unknown>(method: Method, args?: Record<string, unknown>): Promise<T>;
  pair(name?: string): Promise<Device>;
  connect(token?: string): Promise<TestConnection>;
  stop(): Promise<void>;
};

export type TestConnection = {
  welcome: ServerMessage;
  events: { event: string; payload: unknown }[];
  call(method: string, args?: Record<string, unknown>): Promise<Answer>;
  eventsOf<E extends keyof HatstandEvents>(event: E): HatstandEvents[E][];
  send(message: unknown): void;
  closed: Promise<number>;
  socket: WebSocket;
};

/** A computer with no keychain. */
const noKeychainHere = async () => {
  throw new Error('There is no keychain here.');
};
export const noKeychain: Keychain = { read: noKeychainHere, save: noKeychainHere, remove: noKeychainHere };

/** A keychain that lives in memory, with one place for each use. It stays while the test starts the server again. */
export function memoryKeychain() {
  const saved = new Map<string, string>();
  const keychain = (use = ''): Keychain => ({
    read: async () => saved.get(use) ?? null,
    save: async (value) => void saved.set(use, value),
    remove: async () => void saved.delete(use),
  });
  return { keychain, saved };
}

/** Nothing a test does opens a window, or keeps this computer awake. */
const refuseToOpen = async () => {
  throw new Error('A test tried to open something on this computer.');
};
const noDesktop: Pick<HatstandPorts, 'desktop' | 'sleepBlocker'> = {
  desktop: { pick: systemDesktop({ path: '', nodePath: '' }).pick, openPath: refuseToOpen, openLink: refuseToOpen },
  sleepBlocker: { start: () => null, stop: () => {} },
};

const running = new Set<TestServer>();

/** Stops every server a test left running. */
export async function stopServers(): Promise<void> {
  for (const server of running) await server.stop();
}

export const testSettings = (home: string, change: Partial<Settings> = {}): Settings => ({ home, host: '127.0.0.1', port: 0, origins: [], safeMode: true, keyFile: null, realData: false, browser: 'default', ...change });

type StartOptions = Partial<Omit<ServerOptions, 'settings'>> & { settings?: Partial<Settings>; home?: TestHome };

export async function startTestServer({ settings, home = makeHome('hatstand-server-'), ...options }: StartOptions = {}): Promise<TestServer> {
  const logs: string[] = [];
  const userHome = options.userHome ?? home.folder('user');
  mkdirSync(home.paths.home, { recursive: true });
  const server = await startServer({
    log: (line) => logs.push(line),
    webRoot: join(home.root, 'no-web'),
    keychain: () => noKeychain,
    ...options,
    userHome,
    ports: { fetch: noNetwork, ...noDesktop, trash: async () => { throw new Error('A test tried to use the trash.'); }, ...options.ports },
    settings: testSettings(home.paths.home, settings),
  });
  const token = readRunInfo(home.paths.home)?.token ?? '';

  const post = async (path: string, body: unknown, headers: Record<string, string>) => {
    const response = await fetch(`${server.url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return (await response.json()) as unknown;
  };
  const call: TestServer['call'] = async (method, args = {}, as = token) => (await post(`/api/v1/${method}`, args, { authorization: `Bearer ${as}` })) as Answer;

  const testServer: TestServer = {
    ...server,
    home,
    userHome,
    logs,
    token,
    call,
    ask: async <T>(method: Method, args?: Record<string, unknown>) => {
      const answer = await call(method, args);
      if (!answer.ok) throw new Error(`${method}: ${answer.error.code} ${answer.error.message} ${logs.filter((line) => line.includes('bug')).join('\n')}`);
      return answer.result as T;
    },
    pair: async (name = 'Test browser') => {
      const code = new URL(server.pairingLink()).hash.slice(1);
      return (await post('/api/auth/pair', { code, name }, { origin: server.url })) as Device;
    },
    connect: async (as = token) => {
      const { ticket } = (await post('/api/auth/ticket', {}, { authorization: `Bearer ${as}` })) as { ticket: string };
      return openConnection(`${server.url.replace('http', 'ws')}/api/socket?ticket=${ticket}`, server.url);
    },
    stop: async () => {
      running.delete(testServer);
      await server.close();
    },
  };
  running.add(testServer);
  return testServer;
}

export function openConnection(address: string, origin: string): Promise<TestConnection> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(address, { origin });
    const events: TestConnection['events'] = [];
    const waiting = new Map<number, (answer: Answer) => void>();
    let lastId = 0;
    const closed = new Promise<number>((done) => socket.on('close', (code) => done(code)));
    socket.on('error', reject);
    socket.on('unexpected-response', (_request, response) => reject(new Error(`refused ${response.statusCode}`)));
    socket.on('message', (data) => {
      const message = JSON.parse(String(data)) as ServerMessage;
      if (message.type === 'event') events.push({ event: message.event, payload: message.payload });
      if (message.type === 'result') waiting.get(message.id)?.(message);
      if (message.type !== 'welcome') return;
      resolve({
        welcome: message,
        events,
        eventsOf: <E extends keyof HatstandEvents>(name: E) => events.filter((item) => item.event === name).map((item) => item.payload as HatstandEvents[E]),
        call: (method, args = {}) =>
          new Promise((answer) => {
            lastId += 1;
            waiting.set(lastId, answer);
            socket.send(JSON.stringify({ type: 'call', id: lastId, method, args }));
          }),
        send: (content) => socket.send(JSON.stringify(content)),
        closed,
        socket,
      });
    });
  });
}
