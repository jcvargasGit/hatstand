// The whole app for one suite: the server on the data folder of the suite, and a paired browser with no window.
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { methods } from '../../../packages/contract/src/methods/index.ts';
import { freePort, launchBrowser, pairPage, serverProcess } from './server.mjs';

/** Nothing a suite does may open a window or keep this computer awake. */
function quietCommands(folder) {
  const bin = join(folder, 'bin');
  mkdirSync(bin);
  for (const name of ['open', 'xdg-open']) writeFileSync(join(bin, name), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  for (const name of ['caffeinate', 'systemd-inhibit']) writeFileSync(join(bin, name), '#!/bin/sh\nexec sleep 600\n', { mode: 0o755 });
  return bin;
}

/** `path` is the one of the person, with the fake agent first. `env` is what else the server starts with. */
export async function startApp({ home, path, viewport, env = {} }) {
  const own = mkdtempSync(join(tmpdir(), 'hatstand-app-'));
  const userHome = join(own, 'user');
  mkdirSync(userHome);
  // A key file, so no suite reaches the keychain of the person.
  const keyFile = join(own, 'key');
  writeFileSync(keyFile, randomBytes(32).toString('base64'), { mode: 0o600 });
  const server = serverProcess({
    home,
    port: await freePort(),
    env: { HOME: userHome, HATSTAND_PATH: `${quietCommands(own)}:${path}`, HATSTAND_NODE: process.execPath, HATSTAND_KEY_FILE: keyFile, HATSTAND_SAFE_MODE: 'off', ...env },
  });
  let browser = null;
  const close = async () => {
    await browser?.close();
    await server.stop();
    rmSync(own, { recursive: true, force: true });
  };
  try {
    await server.start();
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await pairPage(page, { base: server.url, call: server.call });
    return {
      page,
      context,
      /** Calls a method with its arguments in order, as the screens do. */
      invoke: (method, ...args) => server.call(method, Object.fromEntries(methods[method].args.map(({ name }, index) => [name, args[index]]))),
      /** Stops the server, starts it again on the same data, and opens the page again. */
      restart: async () => {
        await server.stop();
        await server.start();
        await page.goto(server.url);
      },
      output: server.output,
      close,
    };
  } catch (error) {
    console.error(server.output());
    await close();
    throw error;
  }
}
