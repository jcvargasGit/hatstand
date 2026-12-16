// A server with throwaway data and a paired browser with no window, for the browser suites.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const serverFolder = resolve(import.meta.dirname, '../../../apps/server');
const START_WITHIN_MS = 20_000;

const freePort = () =>
  new Promise((done, fail) => {
    const asking = createServer();
    asking.on('error', fail);
    asking.listen(0, '127.0.0.1', () => {
      const { port } = asking.address();
      asking.close(() => done(port));
    });
  });

/** The Chrome or Chromium of this computer. */
async function launchBrowser(args) {
  const tries = [{ channel: 'chrome' }, {}, { executablePath: '/usr/bin/chromium' }, { executablePath: '/usr/bin/google-chrome' }];
  const own = process.env.HATSTAND_TEST_BROWSER;
  const problems = [];
  for (const options of own ? [{ executablePath: own }] : tries) {
    try {
      return await chromium.launch({ ...options, args, headless: true });
    } catch (error) {
      problems.push(error.message.split('\n')[0]);
    }
  }
  throw new Error(`There is no Chrome or Chromium here. Install one, or say where it is with HATSTAND_TEST_BROWSER.\n${problems.join('\n')}`);
}

/** The server with its made-up world: an agent, GitHub, GitLab, Jira and an editor that are not real. */
export const SANDBOX = { entry: 'sandbox/main.ts' };

/** Starts everything, runs the suite, and stops everything, also when it fails. */
export async function withHatstand(name, suite, { env = () => ({}), entry = 'src/main.ts', browserArgs = [] } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-browser-')));
  const home = join(root, 'data');
  const userHome = join(root, 'user');
  mkdirSync(userHome, { recursive: true });
  const port = await freePort();
  let server = null;
  let output = '';

  const start = () =>
    new Promise((done, fail) => {
      server = spawn(process.execPath, ['--import', 'tsx', entry], {
        cwd: serverFolder,
        env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, HOME: userHome, HATSTAND_PATH: process.env.PATH, HATSTAND_HOME: home, HATSTAND_PORT: String(port), HATSTAND_SANDBOX_DIR: root, ...env({ port }) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const timer = setTimeout(() => fail(new Error(`The server did not start.\n${output}`)), START_WITHIN_MS);
      const from = output.length;
      const read = (data) => {
        output += data;
        if (!output.slice(from).includes('running at')) return;
        clearTimeout(timer);
        done();
      };
      server.stdout.on('data', read);
      server.stderr.on('data', read);
    });

  const stop = () =>
    new Promise((done) => {
      if (!server || server.exitCode !== null || server.signalCode !== null) return done();
      server.on('exit', done);
      server.kill('SIGTERM');
    });

  const url = `http://127.0.0.1:${port}`;
  /** Calls a method as a person would do by hand, to prepare the data and to check what was saved. */
  const call = async (method, args = {}) => {
    const { token } = JSON.parse(readFileSync(join(home, 'run', 'server.json'), 'utf8'));
    const response = await fetch(`${url}/api/v1/${method}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(args) });
    const answer = await response.json();
    if (!answer.ok) throw new Error(`${method}: ${answer.error.code} ${answer.error.message}`);
    return answer.result;
  };

  await start();
  const browser = await launchBrowser(browserArgs);
  const failures = [];
  /** A page in a browser of its own, already paired. */
  const openPage = async ({ path = '/', base = url, device = 'Test browser', context: options = {} } = {}) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', ({ message }) => failures.push(`page error: ${message}`));
    const { code } = await call('createPairingCode');
    await page.goto(`${base}/pair#${code}`);
    await page.getByLabel('Name of this device').fill(device);
    await page.getByRole('button', { name: 'Pair this device' }).click();
    await page.waitForURL(`${base}/`);
    await page.locator('.shell').waitFor();
    if (path !== '/') await page.goto(`${base}${path}`);
    return page;
  };

  try {
    await suite({ url, port, root, home, userHome, call, openPage, browser, stopServer: stop, startServer: start, serverOutput: () => output });
    if (failures.length > 0) throw new Error(failures.join('\n'));
    console.log(`${name} test passed`);
  } catch (error) {
    const pages = browser.contexts().flatMap((context) => context.pages());
    for (const [index, page] of pages.entries()) {
      console.error(`page ${index}: ${page.url()}\n${(await page.locator('body').innerText().catch(() => '')).slice(0, 1500)}`);
      if (process.env.HATSTAND_SHOTS) await page.screenshot({ path: join(process.env.HATSTAND_SHOTS, `failure-${index}.png`) }).catch(() => {});
    }
    console.error(output.split('\n').slice(-25).join('\n'));
    console.error(failures.join('\n'));
    console.error(error);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await stop();
    rmSync(root, { recursive: true, force: true });
  }
}

/** Waits until something is true, and says what it was when it never is. */
export async function eventually(read, isRight, what) {
  const end = Date.now() + 15_000;
  let last;
  while (Date.now() < end) {
    last = await read();
    if (isRight(last)) return last;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`${what}: ${JSON.stringify(last)}`);
}
