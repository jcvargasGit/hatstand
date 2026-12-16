import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '@hatstand/contract/schemas';
import { startTestServer, stopServers, type TestServer } from './helpers/server';

afterEach(stopServers);

async function withTwoClients(): Promise<{ server: TestServer; task: Task }> {
  const server = await startTestServer();
  await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
  await server.ask('createCompany', { name: 'Globex', color: '#3b82f6' });
  return { server, task: await server.ask<Task>('createTask', { input: { companyId: 'acme', title: 'Move me' } }) };
}

describe('who receives each event', () => {
  it('a created task reaches every connection of the device that asked, and no other device', async () => {
    const { server, task } = await withTwoClients();
    const [one, other] = [await server.pair('One'), await server.pair('Other')];
    const [first, second, stranger] = [await server.connect(one.token), await server.connect(one.token), await server.connect(other.token)];
    const draftId = await server.ask<string>('openNewTaskWindow', { draft: { companyId: 'acme', title: 'Write me' } });
    const answer = await first.call('finishNewTaskWindow', { draftId, taskId: task.id });
    expect(answer.ok).toBe(true);
    await vi.waitFor(() => expect([first, second, stranger].map((connection) => connection.eventsOf('state-changed').length)).toEqual([1, 1, 1]));
    expect([first, second, stranger].map((connection) => connection.eventsOf('task-created').length)).toEqual([1, 1, 0]);
  });

  it('several changes close together are one event', async () => {
    const { server } = await withTwoClients();
    const connection = await server.connect();
    await Promise.all(['One', 'Two', 'Three'].map((name) => connection.call('createArea', { companyId: 'acme', name })));
    await vi.waitFor(() => expect(connection.eventsOf('state-changed').length).toBe(1));
  });

  it('a call that only reads tells nobody, and neither does one that was refused before it ran', async () => {
    const { server } = await withTwoClients();
    const connection = await server.connect();
    await connection.call('getSnapshot');
    await connection.call('createArea', { companyId: 'acme' });
    await connection.call('createArea', { companyId: 'nobody', name: 'Payments' });
    await connection.call('createArea', { companyId: 'acme', name: 'Payments' });
    await vi.waitFor(() => expect(connection.eventsOf('state-changed').length).toBe(1));
  });
});

describe('a connection', () => {
  it('that sends something strange is closed, and the server goes on', async () => {
    const server = await startTestServer();
    const connection = await server.connect();
    connection.send({ type: 'invented' });
    expect(await connection.closed).toBe(1008);
    expect((await server.connect()).welcome.type).toBe('welcome');
  });

  it('that sends more than 8 MB is closed, and the server goes on', async () => {
    const server = await startTestServer();
    const connection = await server.connect();
    connection.socket.send('x'.repeat(8 * 1024 * 1024 + 1));
    expect(await connection.closed).toBe(1009);
    expect((await server.connect()).welcome.type).toBe('welcome');
  });

  it('whose device disappeared without closing is closed after two pings without an answer', async () => {
    const server = await startTestServer({ pingMs: 20 });
    const gone = await server.connect();
    const here = await server.connect();
    gone.socket.pong = () => {};
    // The library answers pings by itself, so this one stops reading.
    gone.socket.pause();
    await vi.waitFor(() => expect(server.connections()).toBe(1));
    expect((await here.call('listDevices')).ok).toBe(true);
  });
});
