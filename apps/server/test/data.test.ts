import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { Snapshot } from '@hatstand/contract/api';
import type { Company, Task } from '@hatstand/contract/schemas';
import { filesWithContent } from './helpers/files';
import { startTestServer, stopServers, type TestServer } from './helpers/server';

afterEach(stopServers);

const createAcme = (server: TestServer) => server.ask<Company>('createCompany', { name: 'Acme', color: '#3b82f6' });
const createTask = (server: TestServer, title = 'Pay invoices') => server.ask<Task>('createTask', { input: { companyId: 'acme', title } });

describe('the data, using only the network', () => {
  it('keeps a client and a task after a restart', async () => {
    const first = await startTestServer();
    await createAcme(first);
    const task = await createTask(first);
    await first.ask('saveTaskNote', { taskId: task.id, note: 'Ask for the IBAN' });
    await first.stop();

    const second = await startTestServer({ home: first.home });
    const { companies, tasks } = await second.ask<Snapshot>('getSnapshot');
    expect(companies.map(({ name }) => name)).toEqual(['Acme']);
    expect(tasks.map(({ title }) => title)).toEqual(['Pay invoices']);
    expect(await second.ask('readTaskNote', { taskId: task.id })).toBe('Ask for the IBAN');
  });

  it('archives a task and restores it, and null never reaches the disk', async () => {
    const server = await startTestServer();
    await createAcme(server);
    const { id: taskId } = await createTask(server);
    const archived = await server.ask<Task>('updateTask', { taskId, patch: { archivedAt: '2026-01-01T00:00:00.000Z', type: 'report', boardLane: 'ready' } });
    expect(archived).toMatchObject({ archivedAt: '2026-01-01T00:00:00.000Z', type: 'report', boardLane: 'ready' });
    const renamed = await server.ask<Task>('updateTask', { taskId, patch: { title: 'Pay them' } });
    expect(renamed.archivedAt).toBe(archived.archivedAt);
    const restored = await server.ask<Task>('updateTask', { taskId, patch: { archivedAt: null, type: null, boardLane: null } });
    expect(restored).not.toHaveProperty('archivedAt');
    expect(restored).not.toHaveProperty('type');
    expect(restored).not.toHaveProperty('boardLane');
    expect(readFileSync(server.home.paths.taskFile('acme', taskId), 'utf8')).not.toContain('null');
  });

  it('does not clear the other fields with null', async () => {
    const server = await startTestServer();
    await createAcme(server);
    const { id: taskId } = await createTask(server);
    expect(await server.call('updateTask', { taskId, patch: { title: null } })).toMatchObject({ ok: false, error: { code: 'INVALID_PARAMS', issues: [{ path: 'patch.title' }] } });
  });

  it.each([
    ['a client', 'archiveClient', { companyId: 'nobody' }],
    ['a client inside a whole one', 'saveCompany', { company: { id: 'nobody', name: 'Nobody', color: '#000000' } }],
    ['a task', 'readNotes', { taskId: 'nothing' }],
    ['a guide', 'customizePlaybook', { companyId: 'acme', playbookId: 'nothing' }],
  ])('says NOT_FOUND for %s that does not exist', async (_name, method, args) => {
    const server = await startTestServer();
    await createAcme(server);
    expect(await server.call(method, args)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });

  it('refuses an id that would leave the data folder', async () => {
    const server = await startTestServer();
    const outside = filesWithContent(server.home.root);
    expect(await server.call('createPlaybook', { companyId: '../../user', name: 'Escape' })).toMatchObject({ ok: false, error: { code: 'INVALID_PARAMS' } });
    expect(Object.keys(filesWithContent(server.home.root))).toEqual(Object.keys(outside));
    expect(() => server.home.paths.companyFile('../x')).toThrow(/leave the folder/);
    expect(() => server.home.paths.taskFile('acme', '../../x')).toThrow(/leave the folder/);
  });

  it('refuses a default account that does not exist', async () => {
    const server = await startTestServer();
    expect(await server.call('setDefaultAccount', { accountId: 'nobody' })).toMatchObject({ ok: false, error: { code: 'REFUSED' } });
  });

  it('gives the message of the services when they refuse', async () => {
    const server = await startTestServer();
    await createAcme(server);
    const { id: taskId } = await createTask(server);
    await server.ask('createCompany', { name: 'Globex', color: '#3b82f6' });
    await server.ask('archiveClient', { companyId: 'globex' });
    expect(await server.call('changeTaskClient', { taskId, companyId: 'globex' })).toMatchObject({ ok: false, error: { code: 'REFUSED', message: 'Globex is archived. Restore it to give it tasks.' } });
  });
});

it('a note that changed in two places is refused, and the same text twice is not', async () => {
  const server = await startTestServer();
  await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
  const { id: taskId } = await server.ask<{ id: string }>('createTask', { input: { companyId: 'acme', title: 'Pay faster' } });
  await server.ask('saveTaskNote', { taskId, note: 'first', expected: '' });
  expect(await server.call('saveTaskNote', { taskId, note: 'first', expected: '' })).toMatchObject({ ok: true });
  expect(await server.call('saveTaskNote', { taskId, note: 'second', expected: '' })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
  expect(await server.ask('readTaskNote', { taskId })).toBe('first');
  await server.ask('saveTaskNote', { taskId, note: 'third' });
  expect(await server.ask('readTaskNote', { taskId })).toBe('third');
});
