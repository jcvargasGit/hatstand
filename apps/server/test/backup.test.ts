import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupCommand } from '../src/cli/backup';
import { readSettings } from '../src/config';
import { backUp, differences, requireBackup } from '../src/core/backup';
import { takeFolder } from '../src/core/folder-lock';
import { makeHome, type TestHome } from './helpers/home';
import { startTestServer, stopServers, testSettings } from './helpers/server';

let home: TestHome;
let from: string;
let to: string;
beforeEach(() => {
  home = makeHome('hatstand-backup-');
  // A made-up person, whose real folder is only this one.
  from = home.folder('user', '.hatstand');
  to = join(home.root, 'copy');
  mkdirSync(join(from, 'companies/acme/tasks'), { recursive: true });
  writeFileSync(join(from, 'companies/acme/company.yaml'), 'name: Acme\n');
  writeFileSync(join(from, 'companies/acme/secrets.enc'), Buffer.from([0, 255, 7]), { mode: 0o600 });
  mkdirSync(join(from, 'worktrees/acme/api'), { recursive: true });
  writeFileSync(join(from, 'worktrees/acme/api/not-in-git.ts'), 'export {};\n');
  symlinkSync('/nowhere/else', join(from, 'companies/acme/link'));
  mkdirSync(join(from, 'run'));
  writeFileSync(join(from, 'run/server.json'), '{}');
  chmodSync(join(from, 'companies'), 0o700);
});
afterEach(async () => {
  await stopServers();
  home.remove();
});

describe('a copy of a data folder', () => {
  it('has everything, with its permissions, and not what belongs to the program that ran', async () => {
    const text = await backupCommand(['--from', from, '--to', to], home.root);
    expect(text).toContain(to);
    expect(readFileSync(join(to, 'worktrees/acme/api/not-in-git.ts'), 'utf8')).toBe('export {};\n');
    expect(existsSync(join(to, 'run'))).toBe(false);
    expect(await differences(from, to)).toEqual([]);
  });

  it('finds a file that is different, missing or new', async () => {
    await backUp(from, to);
    writeFileSync(join(to, 'companies/acme/company.yaml'), 'name: Acmi\n');
    rmSync(join(to, 'companies/acme/link'));
    writeFileSync(join(to, 'extra'), '');
    expect((await differences(from, to)).sort()).toEqual(['companies/acme/company.yaml is different', 'companies/acme/link is missing', 'extra is only in the copy']);
  });

  it('is refused while a program uses the folder, over another one, and inside itself', async () => {
    const letGo = takeFolder(from);
    await expect(backUp(from, to)).rejects.toThrow('already running');
    letGo();
    await expect(backUp(from, join(from, 'copy'))).rejects.toThrow('cannot be inside');
    mkdirSync(to);
    await expect(backUp(from, to)).rejects.toThrow('already exists');
    await expect(backUp(home.folder('other'), join(home.root, 'second'))).rejects.toThrow('not a data folder');
  });
});

describe('the folder of the app the person works in', () => {
  const real = () => readSettings({ HATSTAND_HOME: from, HATSTAND_REAL_DATA: '1' }, home.folder('user'));

  it('needs the permission and a checked copy', async () => {
    expect(() => readSettings({ HATSTAND_HOME: from }, home.folder('user'))).toThrow('the folder of the app you work in');
    expect(real().realData).toBe(true);
    // This one starts, so its client has to be a whole one.
    rmSync(join(from, 'companies/acme'), { recursive: true });
    const start = () => startTestServer({ settings: { ...testSettings(from), realData: true }, home: { ...home, paths: { ...home.paths, home: from } } });
    await expect(start()).rejects.toThrow('There is no checked copy');
    await backUp(from, to);
    await (await start()).stop();
    rmSync(to, { recursive: true });
    await (await start()).stop();
  });

  it('does not count a copy that is gone before the first use, or the record of another folder', async () => {
    await backUp(from, to);
    const record = readFileSync(join(from, 'server/backup.json'), 'utf8');
    rmSync(to, { recursive: true });
    expect(() => requireBackup(from)).toThrow('There is no checked copy');
    const other = home.folder('other');
    mkdirSync(join(other, 'server'));
    writeFileSync(join(other, 'server/backup.json'), record);
    expect(() => requireBackup(other)).toThrow('There is no checked copy');
  });

  it('leaves out a socket, which has no content', async () => {
    const socket = createServer().listen(join(from, 'a.sock'));
    await new Promise((resolve) => socket.once('listening', resolve));
    await backUp(from, to);
    expect(existsSync(join(to, 'a.sock'))).toBe(false);
    await new Promise((resolve) => socket.close(resolve));
  });

  it('is never any other folder', () => {
    expect(readSettings({ HATSTAND_HOME: home.folder('mine'), HATSTAND_REAL_DATA: '1' }, home.folder('user')).realData).toBe(false);
  });
});
