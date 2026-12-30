import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findAppBrowser, openAppWindow } from '../src/platform/app-window';
import { makeHome, type TestHome } from './helpers/home';

let home: TestHome;
beforeEach(() => {
  home = makeHome();
});
afterEach(() => home.remove());

const command = (name: string, script = 'exit 0') => {
  const file = join(home.folder('bin'), name);
  writeFileSync(file, `#!/bin/sh\n${script}\n`);
  chmodSync(file, 0o755);
  return file;
};
const macWith = (...apps: string[]) => {
  const [shared, own] = [home.folder('Applications'), home.folder('user', 'Applications')];
  for (const app of apps) mkdirSync(join(own, `${app}.app`));
  return findAppBrowser({ platform: 'darwin', path: '', appFolders: [shared, own] });
};

describe('the browser that can open a window of its own', () => {
  it('is an app on macOS, with Chrome first', () => {
    expect(macWith('Brave Browser', 'Google Chrome')).toBe(join(home.folder('user', 'Applications'), 'Google Chrome.app'));
  });

  it('is a command on Linux', () => {
    const chromium = command('chromium');
    expect(findAppBrowser({ platform: 'linux', path: home.folder('bin') })).toBe(chromium);
  });

  it('is none when only other browsers are installed', () => {
    command('firefox');
    expect(macWith('Safari', 'Firefox')).toBeNull();
    expect(findAppBrowser({ platform: 'linux', path: home.folder('bin') })).toBeNull();
  });
});

describe('opening the window', () => {
  const page = 'http://127.0.0.1:4317';

  it('asks macOS for a new window of the app, also when it is already open', async () => {
    const asked = join(home.root, 'asked');
    command('open', `printf '%s\\n' "$@" > "${asked}"`);
    await openAppWindow('/Applications/Google Chrome.app', page, home.folder('bin'));
    expect(readFileSync(asked, 'utf8').trim().split('\n')).toEqual(['-na', '/Applications/Google Chrome.app', '--args', `--app=${page}`]);
  });

  it('does not wait for a browser that stays open, and leaves it running', async () => {
    const closed = join(home.root, 'closed');
    const browser = command('chromium', `sleep 4\ntouch "${closed}"`);
    await openAppWindow(browser, page, '');
    expect(existsSync(closed)).toBe(false);
    await expect.poll(() => existsSync(closed), { timeout: 5_000 }).toBe(true);
  }, 15_000);

  it('fails when the browser does, or is not there', async () => {
    await expect(openAppWindow(command('chromium', 'exit 1'), page, '')).rejects.toThrow(/could not open/);
    await expect(openAppWindow('/no/such/browser', page, '')).rejects.toThrow();
  });
});
