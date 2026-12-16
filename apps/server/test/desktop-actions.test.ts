import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComputerFeatures, Snapshot } from '@hatstand/contract/api';
import { newTaskDraftSchema } from '@hatstand/contract/new-task-draft';
import { describeFeatures } from '../src/cli/check';
import { draftFiles } from '../src/core/draft-files';
import { readFeatures } from '../src/platform/features';
import { systemDesktop, whyNoDesktop } from '../src/platform/system-apps';
import { fakeAgentBin } from './helpers/sessions';
import { makeHome } from './helpers/home';
import { startSandbox } from './helpers/sandbox';
import { startTestServer, stopServers } from './helpers/server';

afterEach(stopServers);

const ofAcme = { companyId: 'acme' };

describe('opening things on the computer of the server', () => {
  async function setup() {
    const { server, world } = await startSandbox();
    const { companies, tasks } = await server.ask<Snapshot>('getSnapshot');
    const opened = (text: string) => vi.waitFor(() => expect(existsSync(join(world.log, 'opened.txt')) && readFileSync(join(world.log, 'opened.txt'), 'utf8')).toContain(text));
    return { server, repo: companies[0]?.projects[0]?.path ?? '', taskId: tasks[0]?.id ?? '', opened };
  }

  it('opens a repository, a document and the notes of a task in the editor', async () => {
    const { server, repo, taskId, opened } = await setup();
    expect(await server.ask('detectEditor')).toBe('VS Code');
    await server.ask('openInEditor', { ...ofAcme, path: repo });
    await opened(`code ${repo}`);
    const document = join(server.home.paths.home, 'companies/acme/knowledge/payments.md');
    mkdirSync(join(document, '..'), { recursive: true });
    writeFileSync(document, '# Payments');
    expect(await server.ask('openClientFileInEditor', { ...ofAcme, path: document })).toBe('VS Code');
    await opened(`code ${document}`);
    await server.ask('readNotes', { taskId });
    expect(await server.ask('openClientInEditor', ofAcme)).toBe('VS Code');
    await opened('acme.code-workspace');
  });

  it('opens a folder and a web link with the app of the system, and refuses any other link', async () => {
    const { server, opened } = await setup();
    await server.ask('openClientFolder', { ...ofAcme, folder: 'knowledge' });
    await opened('open ');
    await server.ask('openLink', { url: 'https://example.com/docs' });
    await opened('open https://example.com/docs');
    expect(await server.call('openLink', { url: 'file:///etc/hosts' })).toMatchObject({ error: { code: 'INVALID_PARAMS' } });
  });

  it('refuses a file that is not of the client', async () => {
    const { server } = await setup();
    expect(await server.call('openInEditor', { ...ofAcme, path: '/etc/hosts' })).toMatchObject({ error: { code: 'REFUSED' } });
  });

  it.each([
    ['linux', {}, 'no desktop session'],
    ['linux', { WAYLAND_DISPLAY: 'wayland-0' }, null],
    ['darwin', { SSH_CONNECTION: '10.0.0.2 22' }, 'through SSH'],
    ['darwin', {}, null],
  ] as const)('on %s with %j says %s', (platform, env, reason) => {
    const answer = whyNoDesktop(env, platform);
    if (reason) expect(answer).toContain(reason);
    else expect(answer).toBeNull();
  });

  it('answers that reason to every method that opens something', async () => {
    const tools = { path: process.env.PATH ?? '', nodePath: process.execPath };
    const desktop = { ...systemDesktop(tools), unavailable: () => 'There is no desktop session.' };
    const server = await startTestServer({ ports: { desktop } });
    await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    for (const [method, args] of [
      ['openClientInEditor', ofAcme],
      ['openClientFolder', { ...ofAcme, folder: 'knowledge' }],
      ['openLink', { url: 'https://example.com' }],
    ] as const) {
      expect(await server.call(method, args), method).toMatchObject({ error: { code: 'REFUSED', message: 'There is no desktop session.' } });
    }
  });
});

describe('a task being written in a tab of its own', () => {
  const draft = (title: string) => newTaskDraftSchema.parse({ companyId: 'acme', title });

  it('is kept when the server starts again, and goes away when the task is made', async () => {
    const first = await startTestServer();
    await first.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    const draftId = await first.ask<string>('openNewTaskWindow', { draft: draft('Pay') });
    await first.ask('saveNewTaskDraft', { draftId, draft: draft('Pay faster') });
    await first.stop();

    const second = await startTestServer({ home: first.home });
    expect(await second.ask('readNewTaskDraft', { draftId })).toMatchObject({ title: 'Pay faster' });
    const task = await second.ask<{ id: string }>('createTask', { input: { companyId: 'acme', title: 'Pay faster' } });
    await second.ask('finishNewTaskWindow', { draftId, taskId: task.id });
    expect(await second.ask('readNewTaskDraft', { draftId })).toBeNull();
  });

  it('is deleted a day after its last change', () => {
    const home = makeHome();
    const folder = join(home.root, 'drafts');
    const drafts = draftFiles(folder);
    for (const id of ['old', 'new']) drafts.set(id, draft(id));
    const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000);
    utimesSync(join(folder, 'old.json'), yesterday, yesterday);
    drafts.removeOld();
    expect([drafts.has('old'), drafts.has('new')]).toEqual([false, true]);
    home.remove();
  });
});

describe('what the computer has', () => {
  it('says how to get what is missing', () => {
    const features = readFeatures({ tools: { path: '/nonexistent', nodePath: '' }, safeMode: true, env: {}, platform: 'linux' });
    expect(features).toMatchObject({ platform: 'linux', keychain: { ok: false }, desktopSession: { ok: false }, git: { ok: false }, agents: { 'claude-code': { ok: false, reason: expect.stringContaining('claude.ai/install') } } });
    const text = describeFeatures(features);
    expect(text).toContain('✗ Claude Code');
    expect(text).toContain('Safe mode        On');
  });

  it('is the same for the screens', async () => {
    const home = makeHome();
    const server = await startTestServer({ ports: { tools: { path: fakeAgentBin(home.root), nodePath: '' } } });
    expect(await server.ask<ComputerFeatures>('computerFeatures')).toMatchObject({ safeMode: true, agents: { 'claude-code': { ok: true } } });
    home.remove();
  });
});
