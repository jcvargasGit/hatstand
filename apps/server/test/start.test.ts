import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { folderLockFile } from '../src/core/folder-lock';
import { makeHome, type TestHome } from './helpers/home';
import { serverEnv, startProcess, type ServerProcess } from './helpers/process';

let home: TestHome;
let env: NodeJS.ProcessEnv;
let started: ServerProcess[] = [];
beforeEach(() => {
  home = makeHome();
  env = serverEnv(home.folder('user'), { HATSTAND_HOME: home.paths.home });
});
afterEach(async () => {
  for (const server of started) {
    server.child.kill('SIGKILL');
    await server.exit;
  }
  started = [];
  home.remove();
});

const start = async () => {
  const server = await startProcess(env);
  started.push(server);
  return server;
};

describe('the process of the server', () => {
  it.each(['SIGTERM', 'SIGINT'] as const)('starts on an empty folder, answers, and ends with %s', async (signal) => {
    const server = await start();
    expect((await fetch(`${server.url}/docs`)).status).toBe(200);
    expect(server.output()).toMatch(/\/pair#[A-Z0-9]{5}-[A-Z0-9]{5}/);
    expect(existsSync(folderLockFile(home.paths.home))).toBe(true);
    server.child.kill(signal);
    expect(await server.exit).toBe(0);
    expect(existsSync(folderLockFile(home.paths.home))).toBe(false);
    expect(existsSync(join(home.paths.home, 'run', 'server.json'))).toBe(false);
  }, 30_000);

  it('starts again after it was killed', async () => {
    const killed = await start();
    killed.child.kill('SIGKILL');
    await killed.exit;
    expect((await fetch(`${(await start()).url}/docs`)).status).toBe(200);
  }, 30_000);

  it('does not start with a wrong setting, and leaves nothing behind', async () => {
    const before = readdirSync(home.paths.home);
    await expect(startProcess({ ...env, HATSTAND_PORT: 'abc' })).rejects.toThrow(/could not start: HATSTAND_PORT/);
    expect(readdirSync(home.paths.home)).toEqual(before);
  }, 30_000);

  it('lets the folder go when its port is taken', async () => {
    const taken = createServer();
    await new Promise<void>((resolve) => taken.listen(0, '127.0.0.1', resolve));
    const address = taken.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    await expect(startProcess({ ...env, HATSTAND_PORT: String(port) })).rejects.toThrow(/could not start/);
    expect(existsSync(folderLockFile(home.paths.home))).toBe(false);
    taken.close();
  }, 30_000);
});
