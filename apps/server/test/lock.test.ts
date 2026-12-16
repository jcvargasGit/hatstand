import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { folderLockFile, takeFolder } from '../src/core/folder-lock';
import { makeHome, type TestHome } from './helpers/home';
import { startTestServer, stopServers } from './helpers/server';

let home: TestHome;
beforeEach(() => {
  home = makeHome();
});
afterEach(async () => {
  await stopServers();
  home.remove();
});

const writeHolder = (holder: unknown) => {
  const file = folderLockFile(home.paths.home);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(holder));
};

describe('one program on a data folder', () => {
  it('refuses a second one, and lets one in when the first leaves', () => {
    const letGo = takeFolder(home.paths.home);
    expect(() => takeFolder(home.paths.home)).toThrow(/already running/);
    letGo();
    takeFolder(home.paths.home)();
  });

  it('takes the place of a process that is gone', async () => {
    const child = spawn(process.execPath, ['-e', '']);
    await new Promise((resolve) => child.on('exit', resolve));
    writeHolder({ pid: child.pid, startedAt: 'Mon Jan  1 00:00:00 2026' });
    takeFolder(home.paths.home)();
  });

  it('takes the place of a process whose number another one has now', () => {
    writeHolder({ pid: process.pid, startedAt: 'Mon Jan  1 00:00:00 2001' });
    takeFolder(home.paths.home)();
  });

  it('takes the place of a lock that cannot be read', () => {
    writeHolder('broken');
    takeFolder(home.paths.home)();
  });

  it('does not remove the lock of another process', () => {
    const letGo = takeFolder(home.paths.home);
    writeHolder({ pid: 1, startedAt: 'now' });
    letGo();
    expect(readFileSync(folderLockFile(home.paths.home), 'utf8')).toContain('"pid":1');
  });

  it('refuses a second server before it changes anything', async () => {
    await startTestServer({ home });
    await expect(startTestServer({ home })).rejects.toThrow(/already running/);
  });
});
