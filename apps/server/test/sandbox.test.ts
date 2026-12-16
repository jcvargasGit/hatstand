import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CloneProgress, RemoteRepo, Snapshot } from '@hatstand/contract/api';
import type { KeyInfo } from '@hatstand/contract/schemas';
import { readSandboxPull } from '../sandbox/remotes';
import { SANDBOX_TOKENS } from '../sandbox/services';
import { noKeychain, prepareSandbox } from '../sandbox/world';
import { makeHome } from './helpers/home';
import { startTestServer, stopServers, testSettings } from './helpers/server';

afterEach(stopServers);

const ofAcme = { companyId: 'acme' };
const GITHUB = { provider: 'github', owner: 'acme' };

async function startSandbox() {
  const root = makeHome('hatstand-sandbox-').root;
  const world = prepareSandbox({ root, slowMs: 20 });
  const base = makeHome();
  const home = { ...base, root, paths: { ...base.paths, home: world.home } };
  const server = await startTestServer({ home, userHome: world.userHome, ports: world.ports, keychain: noKeychain, settings: testSettings(world.home, { keyFile: world.keyFile }) });
  return { server, world };
}

describe('the sandbox', () => {
  it('connects GitHub, downloads two repositories, and brings in issues', async () => {
    const { server, world } = await startSandbox();
    const repos = await server.ask<RemoteRepo[]>('connectGitSource', { ...ofAcme, source: GITHUB, token: 'sandbox-good' });
    expect(repos.map(({ path }) => path)).toEqual(['api', 'docs', 'web']);

    const baseDir = join(world.userHome, 'code');
    const results = await server.ask<CloneProgress[]>('downloadRepos', { ...ofAcme, baseDir, repoPaths: ['api', 'web'] });
    expect(results).toMatchObject([{ path: 'api', state: 'cloned' }, { path: 'web', state: 'cloned' }]);
    expect(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: join(baseDir, 'api'), encoding: 'utf8', env: { PATH: world.ports.tools?.path } }).trim()).toBe('https://github.com/acme/api.git');
    const links = await server.ask<Record<string, string>>('repositoryLinks', ofAcme);
    expect(Object.values(links)).toContain('https://github.com/acme/api');

    await server.ask('syncTrackers', ofAcme);
    const { tasks } = await server.ask<Snapshot>('getSnapshot');
    expect(tasks.map(({ title }) => title)).toContain('The invoices page is slow');
  });

  it('connects GitLab and Jira', async () => {
    const { server } = await startSandbox();
    const repos = await server.ask<RemoteRepo[]>('connectGitSource', { ...ofAcme, source: { provider: 'gitlab', owner: 'acme' }, token: 'sandbox-good' });
    expect(repos.map(({ path }) => path)).toEqual(['platform/deploy', 'tools']);
    await server.ask('importEnvFile', { ...ofAcme, text: 'JIRA_SITE=acme.atlassian.net\nJIRA_EMAIL=ana@example.com\nJIRA_API_TOKEN=sandbox-good' });
    await server.ask('syncTrackers', ofAcme);
    const { tasks } = await server.ask<Snapshot>('getSnapshot');
    expect(tasks.map(({ title }) => title)).toEqual(expect.arrayContaining(['Show the total of the month', 'Rotate the certificates']));
  });

  it.each([
    ['sandbox-good', { result: 'valid' }],
    ['sandbox-slow', { result: 'valid' }],
    ['sandbox-short', { result: 'valid', expiresAt: expect.any(String) }],
    ['sandbox-expired', { result: 'rejected' }],
    ['sandbox-forbidden', null],
  ])('a check of %s gives %j', async (token, check) => {
    expect(Object.keys(SANDBOX_TOKENS)).toContain(token);
    const { server } = await startSandbox();
    for (const name of ['GITHUB_TOKEN', 'GITLAB_TOKEN']) {
      await server.ask('setSecret', { ...ofAcme, name, value: token });
      const answer = await server.call('checkKey', { ...ofAcme, name });
      const key = (await server.ask<KeyInfo[]>('listKeys', ofAcme)).find((item) => item.name === name);
      if (check) expect(key?.check).toMatchObject(check);
      else expect(answer).toMatchObject({ error: { code: 'REFUSED', message: expect.stringContaining('403') } });
    }
  });

  it('turns a pushed branch into a pull request', async () => {
    const { server, world } = await startSandbox();
    await server.ask('connectGitSource', { ...ofAcme, source: GITHUB, token: 'sandbox-good' });
    const baseDir = join(world.userHome, 'code');
    await server.ask('downloadRepos', { ...ofAcme, baseDir, repoPaths: ['api'] });
    const git = (...args: string[]) => execFileSync('git', args, { cwd: join(baseDir, 'api'), stdio: 'pipe', env: { PATH: world.ports.tools?.path, HOME: world.userHome } });
    git('switch', '-qc', 'feat');
    writeFileSync(join(baseDir, 'api', 'new.txt'), 'new');
    git('add', '.');
    git('commit', '-qm', 'Pay faster');
    git('push', '-q', 'origin', 'feat');
    expect(readSandboxPull(world.remotes, 'github.com', 'acme/api', 'feat')).toMatchObject({ title: 'Pay faster', state: 'open', failing: false });
  });

  it('has no way out: an address that is not emulated is an error, for the services and for git', async () => {
    const { server, world } = await startSandbox();
    await expect(world.ports.fetch('https://example.org/data')).rejects.toThrow('does not emulate https://example.org');
    const answer = await server.ask<CloneProgress>('downloadRepoByLink', { ...ofAcme, link: 'https://github.com/someone/else', baseDir: join(world.userHome, 'code') });
    expect(answer.state).toBe('failed');
    expect(() => execFileSync('git', ['ls-remote', 'https://example.org/a.git'], { stdio: 'pipe', env: { PATH: world.ports.tools?.path } })).toThrow(/not allowed/);
  });

  it('keeps its data when it starts again, and starts over when asked', async () => {
    const { server, world } = await startSandbox();
    await server.ask('createCompany', { name: 'Globex', color: '#3b82f6' });
    await server.stop();
    const root = join(world.home, '..');
    prepareSandbox({ root });
    expect(readdirSync(join(world.home, 'companies')).sort()).toEqual(['acme', 'globex']);
    prepareSandbox({ root, fresh: true });
    expect(readdirSync(join(world.home, 'companies'))).toEqual(['acme']);
  });

  it('says in its guide what every token does', () => {
    const guide = readFileSync(join(__dirname, '../SANDBOX.md'), 'utf8');
    for (const token of Object.keys(SANDBOX_TOKENS)) expect(guide).toContain(`\`${token}\``);
    expect(existsSync(join(__dirname, '../sandbox/fake-agent.cjs'))).toBe(true);
  });
});
