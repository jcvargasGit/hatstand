import { describe, expect, it, vi } from 'vitest';
import type { ServerMessage } from '@hatstand/contract/protocol';
import { createConnection, waitBefore, type Socket } from '../src/lib/connection/client';

type FakeSocket = Socket & { sent: Record<string, unknown>[]; receive(message: ServerMessage): void; drop(code?: number): void };

function fakeSocket(): FakeSocket {
  const sent: Record<string, unknown>[] = [];
  const socket: FakeSocket = {
    sent,
    onmessage: null,
    onclose: null,
    send: (data) => sent.push(JSON.parse(String(data)) as Record<string, unknown>),
    close: () => {},
    receive: (message) => socket.onmessage?.call({} as WebSocket, { data: JSON.stringify(message) } as MessageEvent),
    drop: (code = 1006) => socket.onclose?.call({} as WebSocket, { code } as CloseEvent),
  };
  return socket;
}

/** A connection whose server and clock the test moves by hand. */
async function setup({ known = true } = {}) {
  const sockets: FakeSocket[] = [];
  const server = { known, down: false };
  const waits: { ms: number; run: () => void }[] = [];
  const connection = createConnection({
    open: async () => {
      if (server.down) throw new Error('No server.');
      if (!server.known) return null;
      sockets.push(fakeSocket());
      return sockets.at(-1) ?? null;
    },
    wait: (ms, then) => {
      const waiting = { ms, run: then };
      waits.push(waiting);
      return () => void waits.splice(waits.indexOf(waiting), 1);
    },
  });
  const states: string[] = [];
  connection.onState((state) => states.push(state));
  const settle = () => new Promise((done) => setTimeout(done, 0));
  await settle();
  const last = () => sockets.at(-1) ?? fakeSocket();
  const welcome = (version = '1') => last().receive({ type: 'welcome', version, local: true });
  const passTime = async () => {
    waits.splice(0).forEach(({ run }) => run());
    await settle();
  };
  return { connection, server, sockets, states, waits, last, welcome, passTime, settle };
}

const TASK = '0b7f3a52-6c1d-4e0e-9f43-0a4b8f2f7c11';

describe('the states of the connection', () => {
  it('connects, loses the server, and comes back', async () => {
    const { connection, states, last, welcome, passTime } = await setup();
    expect(connection.state()).toBe('connecting');
    welcome();
    last().drop();
    await passTime();
    welcome();
    expect(states).toEqual(['connected', 'lost', 'connected']);
  });

  it('asks to pair when the server does not know the device, and stops trying', async () => {
    const { connection, waits } = await setup({ known: false });
    expect(connection.state()).toBe('not-allowed');
    expect(waits).toEqual([]);
  });

  it('asks to pair when the device is removed while connected', async () => {
    const { connection, last, welcome, waits } = await setup();
    welcome();
    last().drop(4001);
    expect(connection.state()).toBe('not-allowed');
    expect(waits).toEqual([]);
  });

  it('waits longer each time, up to 10 seconds', () => {
    expect([0, 1, 2, 3, 4, 5, 50].map(waitBefore)).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000]);
  });

  it('tries at once when the person comes back to the page', async () => {
    const { connection, server, last, welcome, sockets, settle } = await setup();
    welcome();
    server.down = true;
    last().drop();
    server.down = false;
    connection.tryNow();
    await settle();
    expect(sockets).toHaveLength(2);
  });

  it('notices a connection that died without saying it', async () => {
    const { connection, sockets, welcome, passTime } = await setup();
    welcome();
    connection.tryNow();
    await passTime();
    expect(connection.state()).toBe('lost');
    expect(sockets).toHaveLength(2);
  });

  it('keeps a connection that answers', async () => {
    const { connection, last, welcome, waits } = await setup();
    welcome();
    connection.tryNow();
    last().receive({ type: 'result', id: 1, ok: true, result: [] });
    expect(waits).toEqual([]);
    expect(connection.state()).toBe('connected');
  });

  it('says when the server has another version', async () => {
    const { connection, last, welcome, passTime } = await setup();
    const told = vi.fn();
    connection.onNewVersion(told);
    welcome('1');
    last().drop();
    await passTime();
    welcome('1');
    expect(told).not.toHaveBeenCalled();
    last().drop();
    await passTime();
    welcome('2');
    expect(told).toHaveBeenCalledOnce();
  });
});

describe('calling a method', () => {
  it('sends the arguments with their names, and gives the result', async () => {
    const { connection, last, welcome } = await setup();
    welcome();
    const creating = connection.invoke('createArea', 'acme', 'Payments');
    expect(last().sent).toEqual([{ type: 'call', id: 1, method: 'createArea', args: { companyId: 'acme', name: 'Payments' } }]);
    last().receive({ type: 'result', id: 1, ok: true, result: { id: 'a' } });
    expect(await creating).toEqual({ id: 'a' });
  });

  it('finishes a call that gives nothing back', async () => {
    const { connection, last, welcome } = await setup();
    welcome();
    const saving = connection.invoke('setSecret', 'acme', 'API_KEY', 'made-up');
    last().receive({ type: 'result', id: 1, ok: true });
    expect(await saving).toBeUndefined();
  });

  it.each([
    [{ code: 'REFUSED', message: 'Restore it first.' }, 'Restore it first.'],
    [{ code: 'INVALID_PARAMS', message: 'name: Too long', issues: [{ path: 'name', message: 'Too long' }] }, 'Too long'],
    [{ code: 'INTERNAL', message: 'x', incident: 'ab12' }, 'Something went wrong. The log of the server has the details, with the number ab12.'],
  ] as const)('gives the person a message for %j', async (error, message) => {
    const { connection, last, welcome } = await setup();
    welcome();
    const calling = connection.invoke('createArea', 'acme', 'Payments');
    last().receive({ type: 'result', id: 1, ok: false, error: error as never });
    await expect(calling).rejects.toThrow(message);
  });

  it('makes a read wait while there is no connection, and equal ones become one', async () => {
    const { connection, last, welcome } = await setup();
    const reading = [connection.invoke('readNotes', TASK), connection.invoke('readNotes', TASK)];
    welcome();
    expect(last().sent).toHaveLength(1);
    last().receive({ type: 'result', id: 1, ok: true, result: 'hello' });
    expect(await Promise.all(reading)).toEqual(['hello', 'hello']);
  });

  it('sends a read again when its answer was lost', async () => {
    const { connection, last, welcome, passTime } = await setup();
    welcome();
    const reading = connection.invoke('readNotes', TASK);
    last().drop();
    await passTime();
    welcome();
    expect(last().sent).toMatchObject([{ method: 'readNotes' }]);
    last().receive({ type: 'result', id: 2, ok: true, result: 'hello' });
    expect(await reading).toBe('hello');
  });

  it('refuses a change while there is no connection, and never sends it later', async () => {
    const { connection, last, welcome, passTime } = await setup();
    welcome();
    last().drop();
    await expect(connection.invoke('deleteTask', TASK)).rejects.toMatchObject({ code: 'NOT_CONNECTED' });
    await passTime();
    welcome();
    expect(last().sent).toEqual([]);
  });

  it('never repeats a change whose answer was lost, and says that the result is unknown', async () => {
    const { connection, last, welcome, passTime } = await setup();
    welcome();
    const deleting = connection.invoke('deleteTask', TASK);
    last().drop();
    await expect(deleting).rejects.toMatchObject({ code: 'UNKNOWN_RESULT' });
    await passTime();
    welcome();
    expect(last().sent).toEqual([]);
  });
});

describe('events', () => {
  it('reach who listens, until they stop', async () => {
    const { connection, last, welcome } = await setup();
    const listener = vi.fn();
    const stop = connection.on('task-created', listener);
    welcome();
    const event = { type: 'event', event: 'task-created', payload: { taskId: TASK, companyId: 'acme' } } as const;
    last().receive(event);
    stop();
    last().receive(event);
    expect(listener.mock.calls).toEqual([[event.payload]]);
  });

  it('make every screen read again when the connection returns, and not the first time', async () => {
    const { connection, last, welcome, passTime } = await setup();
    const listener = vi.fn();
    connection.on('state-changed', listener);
    welcome();
    expect(listener).not.toHaveBeenCalled();
    last().drop();
    await passTime();
    welcome();
    expect(listener).toHaveBeenCalledOnce();
  });

  it('of the terminals stop when no terminal is on the page', async () => {
    const { connection, last, welcome } = await setup();
    welcome();
    const [first, second] = [connection.on('session-data', () => {}), connection.on('session-data', () => {})];
    first();
    expect(last().sent).toEqual([]);
    second();
    expect(last().sent).toEqual([{ type: 'unwatch' }]);
  });
});
