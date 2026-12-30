import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

describe('the command that also opens the page', () => {
  const withBrowser = (exitCode = 0) => {
    const bin = home.folder('bin');
    const opened = join(home.folder('opened'), 'pages');
    for (const name of ['open', 'xdg-open']) {
      writeFileSync(join(bin, name), `#!/bin/sh\necho "$1" >> "${opened}"\nexit ${exitCode}\n`);
      chmodSync(join(bin, name), 0o755);
    }
    env = { ...env, PATH: `${bin}:${env.PATH}`, DISPLAY: ':0', HATSTAND_BROWSER: 'default' };
    return () => (existsSync(opened) ? readFileSync(opened, 'utf8').trim().split('\n') : []);
  };
  const open = async () => {
    const server = await startProcess(env, ['src/main.ts', '--open']);
    started.push(server);
    return server;
  };

  it('opens the link that pairs the browser the first time, and only the page after that', async () => {
    const pages = withBrowser();
    const server = await open();
    await expect.poll(pages, { timeout: 10_000 }).toHaveLength(1);
    const [link = ''] = pages();
    expect(server.output()).toContain(link);
    const code = new URL(link).hash.slice(1);
    const paired = await fetch(`${server.url}/api/auth/pair`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ code, name: 'Laptop' }) });
    expect(paired.status).toBe(200);

    const again = await open();
    expect(await again.exit).toBe(0);
    expect(again.output()).toContain('already running');
    expect(pages()[1]).toBe(server.url);
    expect((await fetch(`${server.url}/docs`)).status).toBe(200);

    server.child.kill('SIGTERM');
    await server.exit;
    const restarted = await open();
    await expect.poll(pages, { timeout: 10_000 }).toHaveLength(3);
    expect(pages()[2]).toBe(restarted.url);
  }, 60_000);

  it('keeps the server running when no browser can be opened, and says the address', async () => {
    withBrowser(1);
    const server = await open();
    await expect.poll(server.output, { timeout: 10_000 }).toContain('Open this address yourself:');
    expect((await fetch(`${server.url}/docs`)).status).toBe(200);
  }, 30_000);

  /** A browser with windows of its own, which writes what it was asked to open. */
  const withAppBrowser = (exitCode = 0) => {
    const browser = join(home.folder('bin'), 'app-browser');
    const asked = join(home.folder('opened'), 'windows');
    writeFileSync(browser, `#!/bin/sh\necho "$*" >> "${asked}"\nexit ${exitCode}\n`);
    chmodSync(browser, 0o755);
    env = { ...env, HATSTAND_BROWSER: browser };
    return () => (existsSync(asked) ? readFileSync(asked, 'utf8').trim().split('\n') : []);
  };
  const pair = (server: ServerProcess, link: string) =>
    fetch(`${server.url}/api/auth/pair`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ code: new URL(link).hash.slice(1), name: 'Browser' }) });

  it('opens a window of its own, which gets a link that pairs it also when the default browser was paired before', async () => {
    const pages = withBrowser();
    const windows = withAppBrowser();
    const server = await open();
    await expect.poll(windows, { timeout: 10_000 }).toHaveLength(1);
    expect(windows()[0]).toMatch(/^--app=http:\/\/127\.0\.0\.1:\d+\/pair#/);

    const printed = server.output().match(/http\S+\/pair#\S+/)?.[0] ?? '';
    expect((await pair(server, printed)).status).toBe(200);
    expect(await (await open()).exit).toBe(0);
    const link = windows()[1]?.replace('--app=', '') ?? '';
    expect(link).toContain('/pair#');

    expect((await pair(server, link)).status).toBe(200);
    expect(await (await open()).exit).toBe(0);
    expect(windows()[2]).toBe(`--app=${server.url}`);

    server.child.kill('SIGTERM');
    await server.exit;
    const restarted = await open();
    await expect.poll(windows, { timeout: 10_000 }).toHaveLength(4);
    expect(windows()[3]).toBe(`--app=${restarted.url}`);
    expect(pages()).toEqual([]);
  }, 60_000);

  it('uses the default browser when the window does not open', async () => {
    const pages = withBrowser();
    const windows = withAppBrowser(1);
    const server = await open();
    await expect.poll(pages, { timeout: 10_000 }).toHaveLength(1);
    expect(windows()).toHaveLength(1);
    expect(server.output()).toContain(pages()[0]);
    expect(server.output()).toContain('Trying the default browser');
  }, 30_000);
});
