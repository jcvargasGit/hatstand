import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Company } from '@hatstand/contract/schemas';
import { makeCommittedRepo } from './helpers/home';
import { startTestServer, stopServers, type TestServer } from './helpers/server';

afterEach(stopServers);

const KNOWLEDGE = [
  'Acme pays its providers on the second Tuesday of each month, never before.',
  'The approval of two people is needed for any invoice over ten thousand euros.',
  'Invoices with no purchase order go back to the provider with an explanation.',
].join('\n');

/** A client with one throwaway repository, and knowledge nobody should commit. */
async function setup(safeMode: boolean) {
  const trash = vi.fn(async () => {});
  // Every method, also those whose phase has not arrived, because what is tested is the refusal.
  const server = await startTestServer({ settings: { safeMode }, ports: { trash }, notConnected: new Set() });
  const repo = makeCommittedRepo(server.home.folder('code', 'api'));
  const company = await server.ask<Company>('createCompany', { name: 'Acme', color: '#3b82f6' });
  await server.ask('saveCompany', { company: { ...company, projects: [{ id: 'api', name: 'api', path: repo }] } });
  writeFileSync(join(server.home.paths.knowledgeDir('acme'), 'payments.md'), KNOWLEDGE);
  return { server, repo, trash, hook: join(repo, '.git/hooks/pre-commit') };
}

const commit = (repo: string, text: string) => {
  writeFileSync(join(repo, 'notes.md'), text);
  execFileSync('git', ['add', '.'], { cwd: repo });
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'notes'], { cwd: repo, stdio: 'pipe' });
};

const identity = { name: 'Ana', email: 'ana@example.com', folder: '/code/acme' };
const REFUSED: [string, (server: TestServer) => Record<string, unknown>][] = [
  ['installGuard', () => ({ companyId: 'acme' })],
  ['applyGitIdentity', () => ({ companyId: 'acme', identity })],
  ['createPlanningRepo', (server) => ({ companyId: 'acme', path: join(server.home.root, 'planning') })],
  ['trashBlockedFolder', (server) => ({ companyId: 'acme', baseDir: join(server.home.root, 'code'), repoPath: 'api', typedName: 'api' })],
];

describe('safe mode', () => {
  it.each(REFUSED)('refuses %s, says why, and changes nothing', async (method, args) => {
    const { server, hook, trash, repo } = await setup(true);
    const answer = await server.call(method, args(server));
    expect(answer).toMatchObject({ ok: false, error: { code: 'REFUSED', message: expect.stringContaining('Safe mode is on') } });
    expect(existsSync(hook)).toBe(false);
    expect(existsSync(join(server.home.root, 'planning'))).toBe(false);
    expect(readdirSync(server.userHome)).toEqual([]);
    expect(trash).not.toHaveBeenCalled();
    expect(existsSync(repo)).toBe(true);
  });

  it('leaves the commit check of a removed client where it is', async () => {
    const free = await setup(false);
    await free.server.ask('installGuard', { companyId: 'acme' });
    await free.server.stop();
    const server = await startTestServer({ home: free.server.home });
    await server.ask('archiveClient', { companyId: 'acme' });
    await server.ask('removeClient', { companyId: 'acme', deleteFiles: false });
    expect(existsSync(free.hook)).toBe(true);
  });

  it('off lets a commit be checked, and blocks the knowledge of a client', async () => {
    const { server, repo, hook } = await setup(false);
    const report = await server.ask<{ installed: string[] }>('installGuard', { companyId: 'acme' });
    expect(report.installed).toEqual([repo]);
    expect(existsSync(hook)).toBe(true);
    expect(() => commit(repo, KNOWLEDGE)).toThrow(/hatstand guard blocked this commit/);
    commit(repo, 'Nothing of a client here.');
  });

  it('checks the knowledge written after the check was added, once it is told', async () => {
    const { server, repo } = await setup(false);
    await server.ask('installGuard', { companyId: 'acme' });
    const added = KNOWLEDGE.split('\n').map((line) => `${line} This is new.`).join('\n');
    writeFileSync(join(server.home.paths.knowledgeDir('acme'), 'more.md'), added);
    await server.ask('refreshProtection');
    expect(() => commit(repo, added)).toThrow(/blocked this commit/);
  });
});
