// The window of the desktop: it shows the web app of a server, and refuses everything else. It stays hidden,
// and what it would open in the browser or ask in a dialog is only written down.
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron } from 'playwright-core';
import { eventually } from '../browser/hatstand.mjs';
import { freePort, serverProcess } from '../browser/server.mjs';
import { hiddenWindowEnv } from '../hidden-window.mjs';

const desktop = resolve(import.meta.dirname, '../../../apps/desktop');
const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-window-')));
const [home, userHome, keyFile] = [join(root, 'data'), join(root, 'user'), join(root, 'key')];
mkdirSync(userHome);
writeFileSync(keyFile, randomBytes(32).toString('base64'));
chmodSync(keyFile, 0o600);

/** Opens the window on an address, and writes down what would leave it. */
async function openWindow(address, name) {
  const app = await electron.launch({
    args: [desktop, '--use-mock-keychain'],
    env: { ...process.env, ...hiddenWindowEnv, HATSTAND_HOME: join(root, name), HATSTAND_SERVER_URL: address },
  });
  const page = await app.firstWindow();
  await app.evaluate(({ shell, dialog }) => {
    globalThis.left = { browser: [], asked: 0, answer: 1 };
    shell.openExternal = async (url) => void globalThis.left.browser.push(url);
    dialog.showMessageBoxSync = () => {
      globalThis.left.asked += 1;
      return globalThis.left.answer;
    };
  });
  return { app, page, left: () => app.evaluate(() => globalThis.left), windows: () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((window) => window.isVisible())) };
}

async function showsTheServer() {
  const port = await freePort();
  const server = serverProcess({ home, port, env: { HOME: userHome, HATSTAND_KEY_FILE: keyFile } });
  const { app, page, left, windows } = await openWindow(server.url, 'window');
  try {
    // No server: it says so, and tries again when told.
    await page.getByRole('heading', { name: 'The Hatstand server is not running' }).waitFor();
    await page.getByText('pnpm server:start').waitFor();
    await page.getByText(server.url).waitFor();
    await server.start();
    await page.getByRole('link', { name: 'Try again' }).click();

    // It pairs as any other device.
    const { code } = await server.call('createPairingCode');
    await page.getByLabel('Code').fill(code);
    await page.getByLabel('Name of this device').fill('Window');
    await page.getByRole('button', { name: 'Pair this device' }).click();
    await page.getByRole('heading', { name: 'Add your first client' }).waitFor();
    assert.deepEqual((await server.call('listDevices')).map(({ name }) => name), ['Window']);

    const has = await page.evaluate(() => ({ shell: window.hatstandShell?.version, node: typeof process, load: typeof require }));
    assert.deepEqual(has, { shell: 1, node: 'undefined', load: 'undefined' }, 'the page has the shell and no Node');

    // The form of a task opens in a window of its own, which closes when the task is created.
    await server.call('createCompany', { name: 'Acme', color: '#3b82f6' });
    await page.goto(`${server.url}/c/acme`);
    await page.getByRole('button', { name: 'New task for Acme' }).click();
    await page.getByLabel('Task title').fill('Written in a window');
    const [form] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: 'Open in new window' }).click()]);
    assert.equal(await form.getByLabel('Task title').inputValue(), 'Written in a window');
    const open = await windows();
    assert.equal(open.length, 2);
    if (hiddenWindowEnv.HATSTAND_HEADLESS) assert.ok(open.every((visible) => !visible), 'every window stays hidden in a test');
    await form.getByRole('button', { name: 'Create task' }).click();
    await page.getByRole('heading', { name: 'Written in a window' }).waitFor();
    await eventually(windows, (now) => now.length === 1, 'the window of the form closes');

    // Everything else stays outside.
    const before = page.url();
    await page.evaluate(() => {
      window.open('https://example.com/docs', '_blank', 'noopener');
      for (const address of ['/settings', 'file:///etc/hosts', 'about:blank']) window.open(address, '_blank');
      location.href = 'https://example.com/elsewhere';
    });
    await eventually(left, ({ browser }) => browser.length > 0, 'a web link opens in the browser');
    await page.waitForTimeout(300);
    assert.deepEqual((await left()).browser, ['https://example.com/docs'], 'only the web link leaves');
    assert.equal(page.url(), before, 'the window does not go to another address');
    assert.equal((await windows()).length, 1);
    const permissions = await page.evaluate(async () => [
      await Notification.requestPermission(),
      (await navigator.permissions.query({ name: 'microphone' })).state,
      await new Promise((done) => navigator.geolocation.getCurrentPosition(() => done('granted'), ({ code, PERMISSION_DENIED }) => done(code === PERMISSION_DENIED ? 'denied' : 'failed'))),
    ]);
    assert.deepEqual(permissions, ['granted', 'denied', 'denied']);

    // A click on a notice opens its task.
    const { tasks } = await server.call('getSnapshot');
    await page.goto(`${server.url}/settings`);
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Notifications' }).count(), 0, 'there is no permission to ask for');
    await app.evaluate(({ BrowserWindow }, taskId) => BrowserWindow.getAllWindows()[0].webContents.send('shell:notification-click', taskId), tasks[0].id);
    await page.getByRole('heading', { name: 'Written in a window' }).waitFor();

    // With text that is not saved, it asks before closing.
    await page.evaluate(() => window.addEventListener('beforeunload', (event) => event.preventDefault()));
    const close = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await close();
    await eventually(left, ({ asked }) => asked === 1, 'it asks before closing');
    assert.equal((await windows()).length, 1, 'it stays open');
    await app.evaluate(() => void (globalThis.left.answer = 0));
    const closed = page.waitForEvent('close');
    await close().catch(() => {});
    await closed;
  } catch (error) {
    console.error(page.url(), (await page.locator('body').innerText().catch(() => '')).slice(0, 800));
    console.error(server.output().split('\n').slice(-15).join('\n'));
    throw error;
  } finally {
    await app.close().catch(() => {});
    await server.stop();
  }
}

/** A server that sends the page away, as a wrong proxy would. */
async function refusesRedirects() {
  let arrived = 0;
  const listen = (answer) => new Promise((done) => {
    const server = createServer(answer);
    server.listen(0, '127.0.0.1', () => done(server));
  });
  const addressOf = (server) => `http://127.0.0.1:${server.address().port}`;
  const elsewhere = await listen((_request, response) => {
    arrived += 1;
    response.end('elsewhere');
  });
  const here = await listen((request, response) => {
    if (request.url === '/away') response.writeHead(302, { location: addressOf(elsewhere) }).end();
    else response.writeHead(200, { 'content-type': 'text/html' }).end('<a href="/away">Go</a>');
  });
  const { app, page } = await openWindow(addressOf(here), 'redirects');
  try {
    await page.getByRole('link', { name: 'Go' }).click({ noWaitAfter: true });
    await page.waitForTimeout(500);
    assert.equal(new URL(page.url()).origin, addressOf(here), 'a redirect does not take the window away');
    assert.equal(arrived, 0);
  } finally {
    await app.close();
    here.close();
    elsewhere.close();
  }
}

/** An address that would send the access of this device in the clear. */
async function refusesUnsafeServers() {
  const output = [];
  const started = await electron
    .launch({ args: [desktop], env: { ...process.env, HATSTAND_HEADLESS: '1', HATSTAND_HOME: join(root, 'unsafe'), HATSTAND_SERVER_URL: 'http://desk.example.com' }, timeout: 15_000 })
    .then(async (app) => {
      app.process().stderr.on('data', (data) => output.push(String(data)));
      return new Promise((done) => app.process().once('exit', () => done(false)));
    }, () => false);
  assert.equal(started, false);
}

try {
  await showsTheServer();
  await refusesRedirects();
  await refusesUnsafeServers();
  console.log('window test passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
