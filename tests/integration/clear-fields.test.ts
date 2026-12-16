// The five calls that clear a field of a task still clear it after travelling as JSON.
import { afterAll, describe, expect, it } from 'vitest';
import { taskPatchSchema, type Company, type Task, type TaskPatch } from '@hatstand/contract/schemas';
import { startTestServer, stopServers } from '../../apps/server/test/helpers/server';
import { moveOnBoard } from '../../apps/web/src/lib/board';

const company = { id: 'acme', name: 'Acme', rootDir: '/code', projects: [], subdomains: [] } as unknown as Company;
const item = (task: Partial<Task>) => ({ task: { id: 't', status: 'doing', checklist: [], projectIds: [], worktrees: [], ...task } as Task, company });
const overTheNetwork = (patch: TaskPatch) => taskPatchSchema.parse(JSON.parse(JSON.stringify(patch)));

describe('clearing a field over the network', () => {
  it.each([
    ['restoring a task', 'archivedAt', { archivedAt: null }],
    ['a type that follows the guide again', 'type', { type: null }],
  ] as const)('works for %s', (_name, field, patch) => {
    const arrived = overTheNetwork(patch);
    expect(field in arrived).toBe(true);
    expect(arrived[field]).toBeUndefined();
  });

  it.each([
    ['working', { status: 'todo', boardLane: 'in-review' }],
    ['done', { boardLane: 'in-review' }],
    ['next', { boardLane: 'in-review' }],
  ] as const)('works for a card moved to %s', (lane, task) => {
    const move = moveOnBoard(item(task), lane);
    expect(move).toHaveProperty('patch');
    const arrived = overTheNetwork((move as { patch: TaskPatch }).patch);
    expect('boardLane' in arrived).toBe(true);
    expect(arrived.boardLane).toBeUndefined();
  });
});

describe('on a server', () => {
  afterAll(stopServers);

  it.each([
    ['archivedAt', { archivedAt: '2026-01-01T00:00:00.000Z' }],
    ['type', { type: 'investigation' }],
    ['boardLane', { boardLane: 'in-review' }],
  ] as const)('%s is saved, and is gone after it is cleared', async (field, patch) => {
    const server = await startTestServer();
    await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    const { id: taskId } = await server.ask<Task>('createTask', { input: { companyId: 'acme', title: 'Pay faster' } });
    const saved = async () => (await server.ask<{ tasks: Task[] }>('getSnapshot')).tasks.find((task) => task.id === taskId);
    await server.ask('updateTask', { taskId, patch });
    expect(await saved()).toMatchObject(patch);
    await server.ask('updateTask', { taskId, patch: { [field]: null } });
    expect(await saved()).not.toHaveProperty(field);
  });
});
