import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FolderListing, RepoCandidate, RepoChanges } from '@hatstand/contract/api';
import type { Company } from '@hatstand/contract/schemas';
import { makeCommittedRepo } from './helpers/home';
import { startTestServer, stopServers } from './helpers/server';

afterEach(stopServers);

describe('your repositories, using only the network', () => {
  it('adds the repositories of a folder and shows what changed in one', async () => {
    const server = await startTestServer();
    const code = server.home.folder('code');
    const api = makeCommittedRepo(join(code, 'api'));
    makeCommittedRepo(join(code, 'web'));

    const company = await server.ask<Company>('createCompany', { name: 'Acme', color: '#3b82f6' });
    const found = await server.ask<RepoCandidate[]>('scanRepos', { dir: code });
    expect(found.map(({ name }) => name)).toEqual(['api', 'web']);
    await server.ask('saveCompany', { company: { ...company, rootDir: code, projects: found.map((repo) => ({ ...repo, id: repo.name })) } });

    const task = await server.ask<{ id: string }>('createTask', { input: { companyId: 'acme', title: 'Pay invoices', projectIds: ['api'], isolated: false } });
    writeFileSync(join(api, 'README.md'), 'hello again\n');
    const changes = await server.ask<RepoChanges[]>('taskChanges', { taskId: task.id });
    expect(changes).toMatchObject([{ projectId: 'api', before: [{ path: 'README.md', status: 'modified' }] }]);
    expect(JSON.stringify(await server.ask('taskFileDiff', { taskId: task.id, projectId: 'api', file: 'README.md' }))).toContain('hello again');
  });

  it('says when the folder to look in does not exist, instead of finding nothing', async () => {
    const server = await startTestServer();
    expect(await server.call('scanRepos', { dir: join(server.home.root, 'nowhere') })).toMatchObject({ ok: false, error: { code: 'REFUSED', message: expect.stringContaining('nowhere') } });
  });
});

describe('choosing a folder on the page', () => {
  it('starts in the home folder and gives names and kinds, never content', async () => {
    const server = await startTestServer();
    mkdirSync(join(server.userHome, 'code'));
    writeFileSync(join(server.userHome, 'notes.txt'), 'private text');
    symlinkSync(join(server.userHome, 'code'), join(server.userHome, 'link'));
    symlinkSync(join(server.userHome, 'gone'), join(server.userHome, 'broken'));

    expect(await server.ask<FolderListing>('listFolder', { kind: 'directory' })).toEqual({
      path: server.userHome,
      parent: server.home.root,
      entries: [{ name: 'code', kind: 'directory' }, { name: 'link', kind: 'directory' }],
    });
    const files = await server.ask<FolderListing>('listFolder', { kind: 'file' });
    expect(files.entries).toContainEqual({ name: 'notes.txt', kind: 'file' });
    expect(JSON.stringify(files)).not.toContain('private text');
  });

  it('stops at the top of the disk', async () => {
    const server = await startTestServer();
    expect((await server.ask<FolderListing>('listFolder', { kind: 'directory', path: '/' })).parent).toBeNull();
  });

  it.each([
    ['one that does not exist', 'gone', 'NOT_FOUND'],
    ['a file', 'notes.txt', 'REFUSED'],
  ])('refuses %s', async (_name, name, code) => {
    const server = await startTestServer();
    writeFileSync(join(server.userHome, 'notes.txt'), '');
    expect(await server.call('listFolder', { kind: 'directory', path: join(server.userHome, name) })).toMatchObject({ ok: false, error: { code } });
  });
});
