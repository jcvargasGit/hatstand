// Builds the window with "pnpm install:app" into a throwaway folder and opens it the way Finder does, on a server
// with throwaway data. It is for macOS, and uses a mock keychain.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron } from 'playwright-core';
import { freePort, serverProcess } from './browser/server.mjs';
import { hiddenWindowEnv } from './hidden-window.mjs';

const appRoot = resolve(import.meta.dirname, '../..');
const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-packaged-')));
const [home, userHome, target, keyFile] = [join(root, 'home'), join(root, 'user'), join(root, 'Applications'), join(root, 'key')];
for (const folder of [userHome, target]) mkdirSync(folder, { recursive: true });
writeFileSync(keyFile, randomBytes(32).toString('base64'), { mode: 0o600 });

const installer = (...args) =>
  execFileSync('node', [join(appRoot, 'scripts/install-app.mjs'), ...args], { cwd: appRoot, encoding: 'utf8', env: { ...process.env, HATSTAND_INSTALL_DIR: target } });

const server = serverProcess({ home, port: await freePort(), env: { HOME: userHome, HATSTAND_KEY_FILE: keyFile } });
let app;
try {
  assert.match(installer(), /Installed/);
  const bundle = join(target, 'Hatstand.app');
  execFileSync('codesign', ['--verify', '--deep', bundle]);
  const built = execFileSync('plutil', ['-extract', 'CFBundleVersion', 'raw', join(bundle, 'Contents/Info.plist')], { encoding: 'utf8' }).trim();
  assert.equal(built, execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: appRoot, encoding: 'utf8' }).trim(), 'The app knows which commit it is.');

  const { HATSTAND_HEADLESS } = hiddenWindowEnv;
  await server.start();
  app = await electron.launch({
    executablePath: join(bundle, 'Contents/MacOS/Hatstand'),
    args: ['--use-mock-keychain'],
    cwd: root,
    env: {
      HOME: userHome,
      USER: process.env.USER ?? 'test',
      PATH: '/usr/bin:/bin',
      HATSTAND_HOME: join(root, 'window'),
      HATSTAND_SERVER_URL: server.url,
      ...(HATSTAND_HEADLESS ? { HATSTAND_HEADLESS } : {}),
    },
  });
  const page = await app.firstWindow();
  await page.getByRole('heading', { name: 'Pair this device' }).waitFor();

  const about = await app.evaluate(({ app: electronApp, BrowserWindow }) => ({
    name: electronApp.getName(),
    packaged: electronApp.isPackaged,
    userData: electronApp.getPath('userData'),
    visible: BrowserWindow.getAllWindows().some((window) => window.isVisible()),
  }));
  assert.equal(about.name, 'hatstand', 'The keys saved before the server belong to the keychain entry of this name.');
  assert.equal(about.packaged, true);
  assert.ok(about.userData.startsWith(root), 'The test stays away from the data of the real app.');
  if (HATSTAND_HEADLESS) assert.equal(about.visible, false, 'The test window stays hidden.');

  const replaced = installer('--apply');
  assert.match(replaced, /nothing was replaced/, 'An open app is never replaced.');

  await app.close();
  app = undefined;

  assert.match(installer('--apply'), /Installed/, 'A closed app can be replaced.');
  assert.ok(existsSync(join(bundle, 'Contents/MacOS/Hatstand')));
  console.log('packaged test passed');
} finally {
  await app?.close().catch(() => {});
  await server.stop();
  rmSync(root, { recursive: true, force: true });
}
