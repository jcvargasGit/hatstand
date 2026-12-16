// The parts every browser suite needs: a server with throwaway data, a browser with no window, and a page that is paired.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const serverFolder = resolve(import.meta.dirname, '../../../apps/server');
const START_WITHIN_MS = 20_000;

export const freePort = () =>
  new Promise((done, fail) => {
    const asking = createServer();
    asking.on('error', fail);
    asking.listen(0, '127.0.0.1', () => {
      const { port } = asking.address();
      asking.close(() => done(port));
    });
  });

/** The Chrome or Chromium of this computer. */
export async function launchBrowser(args = []) {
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

/** A server that can stop and start again on the same data. It gets only the environment given here, and never the one of the person. With DISPLAY, a Linux with no screen offers the same buttons as a desktop. */
export function serverProcess({ home, port, entry = 'src/main.ts', env }) {
  let running = null;
  let output = '';
  const start = () =>
    new Promise((done, fail) => {
      running = spawn(process.execPath, ['--import', 'tsx', entry], {
        cwd: serverFolder,
        env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, HATSTAND_PATH: process.env.PATH, HATSTAND_HOME: home, HATSTAND_PORT: String(port), DISPLAY: ':0', ...env },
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
      running.stdout.on('data', read);
      running.stderr.on('data', read);
    });
  const stop = () =>
    new Promise((done) => {
      if (!running || running.exitCode !== null || running.signalCode !== null) return done();
      running.on('exit', done);
      running.kill('SIGTERM');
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
  return { url, start, stop, call, output: () => output };
}

/** Pairs a page that has no access yet, as the link of the terminal does. */
export async function pairPage(page, { base, call, device = 'Test browser' }) {
  const { code } = await call('createPairingCode');
  await page.goto(`${base}/pair#${code}`);
  await page.getByLabel('Name of this device').fill(device);
  await page.getByRole('button', { name: 'Pair this device' }).click();
  await page.waitForURL(`${base}/`);
  await page.locator('#root > *').first().waitFor();
}
