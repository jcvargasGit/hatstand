// The commands of the terminal find the server through .env.local, as "pnpm hatstand" does.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { takeFolder } from '../src/core/folder-lock';
import { readRunInfo, writeRunInfo } from '../src/run-info';
import { makeHome, type TestHome } from './helpers/home';
import { runScript, serverEnv, startProcess, type ServerProcess } from './helpers/process';

let home: TestHome;
let server: ServerProcess | null = null;
beforeEach(() => {
  home = makeHome();
});
afterEach(async () => {
  server?.child.kill('SIGKILL');
  await server?.exit;
  server = null;
  home.remove();
});

const userHome = () => home.folder('user');
/** A terminal with no settings of its own, and a file with these ones. */
const terminalWith = (settings: string, env: NodeJS.ProcessEnv = {}) => {
  const file = join(home.root, 'env');
  writeFileSync(file, settings);
  return serverEnv(userHome(), { TMPDIR: home.folder('tmp'), HATSTAND_ENV_FILE: file, ...env });
};
const startOn = async (folder: string) => {
  server = await startProcess(serverEnv(userHome(), { HATSTAND_HOME: folder }));
  return readRunInfo(folder)?.token ?? '';
};
const failureOf = (run: Promise<string>) => run.then(() => 'It worked.', (error: Error & { stderr: string }) => error.stderr);

describe('the commands of the server in another terminal', () => {
  it('find the server on the folder of the file', async () => {
    const token = await startOn(join(userHome(), 'work'));
    const env = terminalWith('HATSTAND_HOME=~/work\n');
    const [found, invited, devices] = await Promise.all([runScript('server:token', [], env), runScript('server:pair', [], env), runScript('server:devices', [], env)]);
    expect(token).not.toBe('');
    expect(found).toBe(token);
    expect(invited).toMatch(/\/pair#[A-Z0-9]{5}-[A-Z0-9]{5}/);
    expect(devices).toContain('No device is paired');
  }, 30_000);

  it('take nothing from the file when the terminal chooses a folder', async () => {
    await startOn(join(userHome(), 'work'));
    const throwaway = join(userHome(), 'throwaway');
    const failure = await failureOf(runScript('server:token', [], terminalWith('HATSTAND_HOME=~/work\nHATSTAND_SAFE_MODE=wrong\n', { HATSTAND_HOME: throwaway })));
    expect(failure).toContain(throwaway);
    expect(failure).not.toContain('HATSTAND_SAFE_MODE');
  }, 30_000);

  it('say which folders they looked in when there is no server', async () => {
    const failure = await failureOf(runScript('server:token', [], terminalWith('')));
    expect(failure).toContain('not running');
    expect(failure).toContain(join(userHome(), '.hatstand-server-dev'));
    expect(failure).toContain('.env.local');
    expect(failure).not.toContain('HATSTAND_REAL_DATA');
  }, 30_000);

  it('say that a server uses the real folder, without using it', async () => {
    const real = join(userHome(), '.hatstand');
    const letGo = takeFolder(real);
    writeRunInfo(real, { pid: process.pid, port: 1, url: 'http://127.0.0.1:1', token: 'made-up-token' });
    const failure = await failureOf(runScript('server:token', [], terminalWith('')));
    letGo();
    expect(failure).toContain('HATSTAND_HOME=~/.hatstand');
    expect(failure).toContain('HATSTAND_REAL_DATA=1');
    expect(failure).not.toContain('made-up-token');
  }, 30_000);

  it('say when the file they were given does not exist', async () => {
    const failure = await failureOf(runScript('server:token', [], serverEnv(userHome(), { HATSTAND_ENV_FILE: '/no/such/file' })));
    expect(failure).toContain('/no/such/file');
    expect(failure).not.toContain('    at ');
  }, 30_000);
});
