import { spawn } from 'node:child_process';
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StayAwakeStatus } from '@hatstand/contract/api';
import { systemSleepBlocker } from '../src/platform/system-apps';
import { makeHome } from './helpers/home';
import { startTestServer, stopServers } from './helpers/server';

afterEach(stopServers);

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** On Linux, a stand-in that runs the command as the real one does, because a test computer may have no system bus. */
function pathWithInhibit(): string {
  const bin = makeHome().folder('bin');
  const file = join(bin, 'systemd-inhibit');
  writeFileSync(file, '#!/bin/sh\nwhile [ "${1#--}" != "$1" ]; do shift; done\n"$@"\n');
  chmodSync(file, 0o755);
  return `${bin}:${process.env.PATH}`;
}

describe('the command that keeps the computer awake', () => {
  const start = () => {
    const server = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    const blocker = systemSleepBlocker({ path: pathWithInhibit(), nodePath: process.execPath }, server.pid);
    const id = blocker.start('prevent-display-sleep');
    const [command] = blocker.processes();
    return { server, blocker, id: id ?? -1, command: command?.pid ?? -1 };
  };

  it('ends when the server is killed', async () => {
    const { server, command } = start();
    expect(isRunning(command)).toBe(true);
    server.kill('SIGKILL');
    await vi.waitFor(() => expect(isRunning(command)).toBe(false), { timeout: 8000 });
  }, 10_000);

  it('ends when it is no longer needed', async () => {
    const { server, blocker, id, command } = start();
    blocker.stop(id);
    await vi.waitFor(() => expect(isRunning(command)).toBe(false));
    server.kill('SIGKILL');
  });
});

describe('staying awake, using only the network', () => {
  it('follows what the person chose, and lets the computer sleep when the server stops', async () => {
    const sleepBlocker = { start: vi.fn(() => 1), stop: vi.fn() };
    const server = await startTestServer({ ports: { sleepBlocker } });
    await server.ask('setStayAwake', { mode: 'always' });
    expect(await server.ask<StayAwakeStatus>('getStayAwake')).toEqual({ mode: 'always', active: true });
    await server.stop();
    expect(sleepBlocker.stop).toHaveBeenCalledWith(1);
  });

  it('says that it is not active when this computer cannot', async () => {
    const server = await startTestServer();
    await server.ask('setStayAwake', { mode: 'always' });
    expect(await server.ask<StayAwakeStatus>('getStayAwake')).toEqual({ mode: 'always', active: false });
  });
});
