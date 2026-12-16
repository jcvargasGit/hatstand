// The connection with the server: one WebSocket, which opens again by itself when it is lost.
import type { HatstandApi, HatstandEvents } from '@hatstand/contract/api';
import type { Connection, ConnectionState } from '@hatstand/contract/connection';
import { methods, type MethodName } from '@hatstand/contract/methods/index';
import { DEVICE_REMOVED, serverMessageSchema, type ClientMessage, type ServerMessage } from '@hatstand/contract/protocol';
import { failureOf, notConnected, unknownResult } from './call-failed';

/** The part of a WebSocket this uses, so a test can give another one. */
export type Socket = Pick<WebSocket, 'send' | 'close' | 'onmessage' | 'onclose'>;

type Deps = {
  /** Opens a socket for this device. Null when the server does not know the device. */
  open(): Promise<Socket | null>;
  wait(ms: number, then: () => void): () => void;
};

export type ServerInfo = { version: string; local: boolean };

export type ServerConnection = Connection & {
  server(): ServerInfo | null;
  /** The server has a web app that is not the one of this page. */
  onNewVersion(listener: () => void): () => void;
  /** Tries now instead of waiting. Also notices a connection that died without saying it. */
  tryNow(): void;
};

type Call = { method: MethodName; args: Record<string, unknown>; resolve(result: unknown): void; reject(error: Error): void };
type WaitingRead = Call & { promise: Promise<unknown> };

const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 10_000;
const ANSWER_WITHIN_MS = 5_000;

export const waitBefore = (attempt: number) => Math.min(FIRST_WAIT_MS * 2 ** attempt, LONGEST_WAIT_MS);

const named = (method: MethodName, args: readonly unknown[]): Record<string, unknown> => Object.fromEntries(methods[method].args.map(({ name }, index) => [name, args[index]]));

const readMessage = (data: unknown): ServerMessage | null => {
  const message = serverMessageSchema.safeParse(JSON.parse(String(data)));
  return message.success ? message.data : null;
};

export function createConnection({ open, wait }: Deps): ServerConnection {
  let state: ConnectionState = 'connecting';
  let socket: Socket | null = null;
  let server: ServerInfo | null = null;
  let attempt = 0;
  let lastId = 0;
  let cancelWait: (() => void) | null = null;
  const sent = new Map<number, Call>();
  const waitingReads = new Map<string, WaitingRead>();
  const stateListeners = new Set<(state: ConnectionState) => void>();
  const versionListeners = new Set<() => void>();
  const eventListeners = new Map<string, Set<(payload: never) => void>>();

  const emit = (event: string, payload: unknown) => eventListeners.get(event)?.forEach((listener) => listener(payload as never));
  const send = (message: ClientMessage) => socket?.send(JSON.stringify(message));

  const change = (next: ConnectionState) => {
    if (next === state) return;
    state = next;
    stateListeners.forEach((listener) => listener(next));
  };

  const sendCall = (call: Call) => {
    lastId += 1;
    sent.set(lastId, call);
    send({ type: 'call', id: lastId, method: call.method, args: call.args });
  };

  /** A read waits for the connection. Equal ones become one, because they would get the same answer. */
  const waitAsRead = (method: MethodName, args: Record<string, unknown>): Promise<unknown> => {
    const key = JSON.stringify([method, args]);
    const same = waitingReads.get(key);
    if (same) return same.promise;
    let settle: Pick<Call, 'resolve' | 'reject'> = { resolve: () => {}, reject: () => {} };
    const promise = new Promise<unknown>((resolve, reject) => {
      settle = { resolve, reject };
    });
    waitingReads.set(key, { method, args, promise, ...settle });
    return promise;
  };

  const welcome = (info: ServerInfo) => {
    const isBack = state === 'lost';
    const isNewVersion = server !== null && server.version !== info.version;
    server = info;
    attempt = 0;
    // First the texts that could not be saved, then the reads, so a read already sees them.
    change('connected');
    const reads = [...waitingReads.values()];
    waitingReads.clear();
    reads.forEach(sendCall);
    if (isBack) emit('state-changed', null);
    if (isNewVersion) versionListeners.forEach((listener) => listener());
  };

  const receive = (message: ServerMessage) => {
    if (message.type === 'welcome') welcome({ version: message.version, local: message.local });
    if (message.type === 'event') emit(message.event, message.payload);
    if (message.type !== 'result') return;
    const call = sent.get(message.id);
    sent.delete(message.id);
    if (message.ok) call?.resolve(message.result);
    else call?.reject(failureOf(message.error));
  };

  const scheduleNext = () => {
    cancelWait?.();
    cancelWait = wait(waitBefore(attempt), () => {
      cancelWait = null;
      void connect();
    });
    attempt += 1;
  };

  const lose = (next: ConnectionState) => {
    socket = null;
    change(next);
    const unanswered = [...sent.values()];
    sent.clear();
    for (const call of unanswered) {
      if (methods[call.method].repeat) waitAsRead(call.method, call.args).then(call.resolve, call.reject);
      else call.reject(unknownResult());
    }
  };

  let connecting = false;
  const connect = async () => {
    if (connecting || socket) return;
    connecting = true;
    try {
      const opened = await open();
      if (!opened) {
        lose('not-allowed');
        return;
      }
      socket = opened;
      opened.onmessage = ({ data }) => {
        const message = readMessage(data);
        if (message) receive(message);
      };
      opened.onclose = ({ code }) => {
        if (socket !== opened) return;
        if (code === DEVICE_REMOVED) {
          lose('not-allowed');
          return;
        }
        lose(server ? 'lost' : 'connecting');
        scheduleNext();
      };
    } catch {
      scheduleNext();
    } finally {
      connecting = false;
    }
  };

  /** A computer that slept can keep a connection that no longer works, and nothing tells the page. */
  const checkAnswer = () => {
    const asked = socket;
    const stop = wait(ANSWER_WITHIN_MS, () => {
      if (socket !== asked) return;
      asked?.close();
      lose('lost');
      void connect();
    });
    sendCall({ method: 'listDevices', args: {}, resolve: stop, reject: stop });
  };

  void connect();

  return {
    invoke: <M extends keyof HatstandApi>(method: M, ...args: Parameters<HatstandApi[M]>) => {
      const given = named(method, args);
      if (state === 'connected') return new Promise((resolve, reject) => sendCall({ method, args: given, resolve, reject })) as ReturnType<HatstandApi[M]>;
      return (methods[method].repeat ? waitAsRead(method, given) : Promise.reject(notConnected())) as ReturnType<HatstandApi[M]>;
    },
    on: <E extends keyof HatstandEvents>(event: E, listener: (payload: HatstandEvents[E]) => void) => {
      const listeners = eventListeners.get(event) ?? new Set();
      eventListeners.set(event, listeners.add(listener));
      return () => {
        listeners.delete(listener);
        // No terminal is on the page, so the server can stop sending what they write.
        if (event === 'session-data' && listeners.size === 0 && state === 'connected') send({ type: 'unwatch' });
      };
    },
    state: () => state,
    onState: (listener) => {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    server: () => server,
    onNewVersion: (listener) => {
      versionListeners.add(listener);
      return () => versionListeners.delete(listener);
    },
    tryNow: () => {
      if (state === 'connected') checkAnswer();
      else if (state !== 'not-allowed') {
        cancelWait?.();
        void connect();
      }
    },
  };
}
