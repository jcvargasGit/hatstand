// Opens a page in a window of its own, with no tabs or address bar, which browsers based on Chromium have.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { findExecutable } from '../core/shell';

const MAC_APPS = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'];
const LINUX_COMMANDS = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'];
/** A browser that was closed stays as the command that opened it. By then its window is there. */
const OPENS_WITHIN_MS = 3_000;

type Computer = { path: string; platform?: NodeJS.Platform; appFolders?: string[] };

/** The browser of this computer that can open such a window: an app on macOS, and a command on Linux. */
export function findAppBrowser({ path, platform = process.platform, appFolders = ['/Applications', join(homedir(), 'Applications')] }: Computer): string | null {
  if (platform === 'darwin') return MAC_APPS.flatMap((name) => appFolders.map((folder) => join(folder, `${name}.app`))).find((app) => existsSync(app)) ?? null;
  for (const command of LINUX_COMMANDS) {
    const executable = findExecutable(command, path);
    if (executable) return executable;
  }
  return null;
}

function commandFor(browser: string, page: string, path: string): [string, string[]] {
  if (!browser.endsWith('.app')) return [browser, [`--app=${page}`]];
  const open = findExecutable('open', path);
  if (!open) throw new Error('This computer has no open, so no app can be opened.');
  // Without -n, a browser that is already open ignores what comes after --args.
  return [open, ['-na', browser, '--args', `--app=${page}`]];
}

export async function openAppWindow(browser: string, page: string, path: string): Promise<void> {
  const [command, args] = commandFor(browser, page, path);
  await new Promise<void>((resolve, reject) => {
    // A group of its own, so stopping the server with Ctrl+C does not close the browser.
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.unref();
    const timer = setTimeout(resolve, OPENS_WITHIN_MS);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`${browser} could not open a window.`));
    });
  });
}
