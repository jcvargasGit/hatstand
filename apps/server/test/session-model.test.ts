import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '@hatstand/contract/api';
import type { AgentModel, Session } from '@hatstand/contract/schemas';
import { startSandbox } from './helpers/sandbox';
import { stopServers } from './helpers/server';

afterEach(stopServers);
vi.setConfig({ testTimeout: 30_000 });

const ENOUGH = { timeout: 15_000, interval: 50 };
const claude = (name: string): AgentModel => ({ agent: 'claude-code', name });

/** The model each launch of the fake agent was given, in order. */
function launchedModels(log: string): (string | undefined)[] {
  const file = join(log, 'launches.jsonl');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => {
      const { args } = JSON.parse(line) as { args: string[] };
      return args.includes('--model') ? args[args.indexOf('--model') + 1] : undefined;
    });
}

describe('the model a session starts with', () => {
  it('follows the client, then the task, and goes back to the default of the agent', async () => {
    const { server, world } = await startSandbox();
    const { tasks, companies } = await server.ask<Snapshot>('getSnapshot');
    const [task] = tasks;
    const company = companies.find((item) => item.id === task?.companyId);
    if (!task || !company) throw new Error('The sandbox has no task.');
    const launched = (models: (string | undefined)[]) => vi.waitFor(() => expect(launchedModels(world.log)).toEqual(models), ENOUGH);

    const session = await server.ask<Session>('startSession', { taskId: task.id });
    await launched([undefined]);

    const stop = async () => {
      await server.ask('stopSession', { sessionId: session.id });
      await vi.waitFor(async () => expect((await server.ask<Snapshot>('getSnapshot')).sessions.find(({ id }) => id === session.id)?.state).toBe('stopped'), ENOUGH);
    };

    await stop();
    await server.ask('saveCompany', { company: { ...company, model: claude('sonnet') } });
    await server.ask('resumeSession', { sessionId: session.id });
    await launched([undefined, 'sonnet']);

    await stop();
    await server.ask('updateTask', { taskId: task.id, patch: { model: claude('opus') } });
    await server.ask('resumeSession', { sessionId: session.id });
    await launched([undefined, 'sonnet', 'opus']);

    await stop();
    await server.ask('updateTask', { taskId: task.id, patch: { model: null } });
    await server.ask('saveCompany', { company });
    await server.ask('resumeSession', { sessionId: session.id });
    await launched([undefined, 'sonnet', 'opus', undefined]);
  });
});
