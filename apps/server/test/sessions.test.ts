import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionOutput, Snapshot } from '@hatstand/contract/api';
import type { Session, Task } from '@hatstand/contract/schemas';
import { startSandbox } from './helpers/sandbox';
import { startTestServer, stopServers, type TestConnection, type TestServer } from './helpers/server';

afterEach(stopServers);

const ENOUGH = { timeout: 15_000, interval: 50 };
const CLEARS_THE_LINE = '\x15';
vi.setConfig({ testTimeout: 30_000 });

const ready = 'fake claude is ready';

async function firstTask(server: TestServer): Promise<Task> {
  const [task] = (await server.ask<Snapshot>('getSnapshot')).tasks;
  if (!task) throw new Error('The sandbox has no task.');
  return task;
}
const launches = (log: string) => (existsSync(join(log, 'launches.jsonl')) ? readFileSync(join(log, 'launches.jsonl'), 'utf8').trim().split('\n') : []);
const output = (server: TestServer, sessionId: string) => server.ask<SessionOutput>('readSessionOutput', { sessionId });
const showsText = (server: TestServer, sessionId: string, text: string) => vi.waitFor(async () => expect((await output(server, sessionId)).text).toContain(text), ENOUGH);

/** What one page shows of a terminal: what it read, and what arrived after. */
async function watchTerminal(connection: TestConnection, sessionId: string, from = 0): Promise<() => string> {
  const answer = await connection.call('readSessionOutput', { sessionId, from });
  const read = (answer.ok ? answer.result : { text: '', end: 0 }) as SessionOutput;
  return () => read.text + connection.eventsOf('session-data').filter((event) => event.sessionId === sessionId && event.end > read.end).map((event) => event.data).join('');
}

/** Hatstand writes a first prompt and leaves it for the person to send. */
async function clearThePrompt(server: TestServer, sessionId: string): Promise<void> {
  await vi.waitFor(async () => expect((await server.ask<Snapshot>('getSnapshot')).sessions.find(({ id }) => id === sessionId)?.draft).toBe(true), ENOUGH);
  await server.ask('writeSession', { sessionId, data: CLEARS_THE_LINE });
}

/** A task with the opening prompt taken away, so the test is the only one that types. */
async function startQuietly(server: TestServer) {
  await server.ask('setAutoSendPrompt', { enabled: false });
  const task = await firstTask(server);
  const session = await server.ask<Session>('startSession', { taskId: task.id });
  await clearThePrompt(server, session.id);
  return { task, session };
}

describe('a session, using only the network', () => {
  it('starts, answers what is typed, and stops', async () => {
    const { server } = await startSandbox();
    const { session } = await startQuietly(server);
    await server.ask('writeSession', { sessionId: session.id, data: 'hello\r' });
    await showsText(server, session.id, 'fake claude heard:');
    await server.ask('stopSession', { sessionId: session.id });
    await vi.waitFor(async () => expect((await server.ask<Snapshot>('getSnapshot')).sessions).toMatchObject([{ id: session.id, state: 'stopped' }]), ENOUGH);
    expect((await output(server, session.id)).text).toContain('hello');
  });

  it('keeps the order of 1,000 quick keys', async () => {
    const { server } = await startSandbox();
    const { session } = await startQuietly(server);
    const connection = await server.connect();
    const keys = Array.from({ length: 1000 }, (_, index) => String.fromCharCode(97 + ((index * 7) % 26)));
    for (const data of keys) void connection.call('writeSession', { sessionId: session.id, data });
    await showsText(server, session.id, keys.join(''));
  });

  it('gives one agent when two devices start the same task at once', async () => {
    const { server, world } = await startSandbox();
    const task = await firstTask(server);
    const [phone, laptop] = await Promise.all([server.connect((await server.pair('Phone')).token), server.connect((await server.pair('Laptop')).token)]);
    const answers = await Promise.all([phone, laptop].map((device) => device.call('startSession', { taskId: task.id })));
    const ids = answers.map((answer) => (answer.ok ? (answer.result as Session).id : answer.error.message));
    expect(ids[0]).toBe(ids[1]);
    await showsText(server, ids[0] ?? '', ready);
    expect(launches(world.log)).toHaveLength(1);
  });

  it('goes on without a page, and the page that comes back misses and repeats nothing', async () => {
    const { server } = await startSandbox();
    const { session } = await startQuietly(server);
    const first = await server.connect();
    const before = await watchTerminal(first, session.id);
    void first.call('writeSession', { sessionId: session.id, data: '/lines 300\r' });
    await vi.waitFor(() => expect(before()).toContain('line 1\r\n'), ENOUGH);
    first.socket.terminate();
    await first.closed;
    const shown = before();

    await server.ask('writeSession', { sessionId: session.id, data: '/lines 20\r' });
    const second = await server.connect();
    const after = await watchTerminal(second, session.id, shown.length);
    await vi.waitFor(() => expect((shown + after()).match(/line 20\r\n/g)).toHaveLength(2), ENOUGH);
    expect(shown + after()).toBe((await output(server, session.id)).text);
  });

  it('sends the text of a terminal only to the pages that show it', async () => {
    const { server } = await startSandbox();
    const { session } = await startQuietly(server);
    const [watching, other] = await Promise.all([server.connect(), server.connect()]);
    const text = await watchTerminal(watching, session.id);
    await server.ask('writeSession', { sessionId: session.id, data: 'hello\r' });
    await vi.waitFor(() => expect(text()).toContain('heard'), ENOUGH);
    expect(other.eventsOf('session-data')).toEqual([]);

    watching.send({ type: 'unwatch' });
    await watching.call('getSnapshot');
    const seen = watching.eventsOf('session-data').length;
    await server.ask('writeSession', { sessionId: session.id, data: 'again\r' });
    await showsText(server, session.id, 'again');
    expect(watching.eventsOf('session-data')).toHaveLength(seen);
  });

  it('follows the size of the page that typed last', async () => {
    const { server } = await startSandbox();
    const { session } = await startQuietly(server);
    const [large, small] = await Promise.all([server.connect(), server.connect()]);
    const sessionId = session.id;
    await Promise.all([large, small].map((page) => page.call('readSessionOutput', { sessionId })));
    await large.call('resizeSession', { sessionId, cols: 150, rows: 40 });
    await large.call('writeSession', { sessionId, data: ' ' });
    await small.call('resizeSession', { sessionId, cols: 70, rows: 20 });
    await large.call('writeSession', { sessionId, data: '\r/size\r' });
    await showsText(server, sessionId, 'size 150x40');
    await small.call('writeSession', { sessionId, data: '/size\r' });
    await showsText(server, sessionId, 'size 70x20');
    const sizes = (page: TestConnection) => page.eventsOf('session-size').map(({ cols, rows }) => `${cols}x${rows}`);
    expect([sizes(large).at(-1), sizes(small)]).toEqual(['70x20', ['150x40', '150x40', '70x20']]);
  });

  it('shows the pull request of what the agent pushed', async () => {
    const { server, world } = await startSandbox();
    await server.ask('setAutoSendPrompt', { enabled: false });
    await server.ask('connectGitSource', { companyId: 'acme', source: { provider: 'github', owner: 'acme' }, token: 'sandbox-good' });
    await server.ask('downloadRepos', { companyId: 'acme', baseDir: join(world.userHome, 'code'), repoPaths: ['api'] });
    const { companies } = await server.ask<Snapshot>('getSnapshot');
    const api = companies[0]?.projects.find((project) => project.name === 'api');
    const task = await server.ask<Task>('createTask', { input: { companyId: 'acme', title: 'Pay faster', projectIds: [api?.id] } });
    const session = await server.ask<Session>('startSession', { taskId: task.id });
    await clearThePrompt(server, session.id);
    await server.ask('writeSession', { sessionId: session.id, data: '/copy api\r' });
    await showsText(server, session.id, 'fake claude works in');
    await server.ask('writeSession', { sessionId: session.id, data: '/write fast.txt now\r' });
    await showsText(server, session.id, 'fake claude wrote');
    await server.ask('writeSession', { sessionId: session.id, data: '/push Pay faster\r' });
    await showsText(server, session.id, 'fake claude pushed');
    await server.ask('refreshReviews', { taskId: task.id });
    const { reviews } = await server.ask<Snapshot>('getSnapshot');
    expect(reviews[task.id]).toMatchObject({ pulls: [{ title: 'Pay faster', state: 'open', ci: 'passing' }] });
  });
});

describe('a session while the keys are closed', () => {
  it('does not start for a client with keys, and starts for one with none', async () => {
    const first = await startSandbox();
    const task = await firstTask(first.server);
    await first.server.ask('setSecret', { companyId: 'acme', name: 'API_KEY', value: 'made-up' });
    await first.server.ask('createCompany', { name: 'Globex', color: '#3b82f6' });
    const free = await first.server.ask<Task>('createTask', { input: { companyId: 'globex', title: 'No keys here' } });
    await first.server.stop();
    const keyFile = join(first.world.home, 'server', 'key.json');
    writeFileSync(keyFile, readFileSync(keyFile, 'utf8').replace('"key-file"', '"keychain"'));

    const { server, world } = await startSandbox(first.home);
    expect(await server.call('startSession', { taskId: task.id })).toMatchObject({ ok: false, error: { code: 'KEYS_LOCKED' } });
    expect((await server.ask<Snapshot>('getSnapshot')).sessions).toEqual([]);
    expect(await server.call('startSession', { taskId: free.id })).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(launches(world.log)).toHaveLength(1), ENOUGH);
  });
});

describe('questions to an agent', () => {
  const ask = (connection: TestConnection, question: string) => connection.call('askBacklogChat', { request: { key: 'backlog', companyId: 'acme', question } });

  it('answers, and a new one takes the place of the one before only in the same device', async () => {
    const { server } = await startSandbox();
    const [phone, laptop] = await Promise.all([server.connect((await server.pair('Phone')).token), server.connect((await server.pair('Laptop')).token)]);
    const replaced = ask(phone, 'Answer slowly, please');
    const answers = [await ask(laptop, 'What is next?'), await ask(phone, 'And now?')];
    expect(answers).toMatchObject([{ ok: true, result: { answer: 'This is the answer of the fake agent.' } }, { ok: true }]);
    expect(await replaced).toMatchObject({ ok: false, error: { code: 'REFUSED', message: 'The question was cancelled.' } });
  });

  it('says why the agent failed, and improves a description', async () => {
    const { server } = await startSandbox();
    const connection = await server.connect();
    expect(await ask(connection, 'Answer badly')).toMatchObject({ error: { code: 'REFUSED', message: expect.stringContaining('The fake agent failed') } });
    const request = { key: 'form', companyId: 'acme', title: 'Pay faster', description: 'Make it fast' };
    expect(await connection.call('suggestDescription', { request })).toMatchObject({ ok: true, result: { description: 'A clearer description, from the fake agent.' } });
  });
});

describe('the sign-in of an agent', () => {
  it('shows its terminal as any other', async () => {
    const { server } = await startSandbox();
    const { accounts } = await server.ask<Snapshot>('getSnapshot');
    const accountId = accounts.accounts[0]?.id ?? '';
    expect(await server.ask('checkAgent', { accountId })).toMatchObject({ installed: true, signedIn: true });
    const sessionId = await server.ask<string>('startAgentSignIn', { accountId });
    await showsText(server, sessionId, 'Press Enter to sign in');
    await server.ask('writeSession', { sessionId, data: '\r' });
    await vi.waitFor(async () => expect((await server.call('readSessionOutput', { sessionId })).ok).toBe(false), ENOUGH);
  });
});

it('a computer with no agent says how to go on', async () => {
  const server = await startTestServer({ ports: { tools: { path: '/nonexistent', nodePath: process.execPath } } });
  await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
  const task = await server.ask<Task>('createTask', { input: { companyId: 'acme', title: 'Pay faster' } });
  const answer = await server.call('startSession', { taskId: task.id });
  expect(answer).toMatchObject({ ok: false, error: { code: 'REFUSED' } });
});
