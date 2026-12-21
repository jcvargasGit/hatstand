// Opens Hatstand on this computer, for "pnpm hatstand": in a window of its own when there is a browser for it, or else in the default browser.
import { callServer } from './cli/running';
import type { BrowserChoice } from './config';
import { findAppBrowser, openAppWindow } from './platform/app-window';
import { systemDesktop, whyNoDesktop } from './platform/system-apps';
import type { RunInfo } from './run-info';

/**
 * The address to open. A browser can enter without a code only after it was paired, and each one is paired apart.
 * So the window of its own and the default browser are asked about separately.
 */
export type PageFor = (appWindow: boolean) => Promise<string>;

export const pageOf =
  (server: RunInfo): PageFor =>
  async (appWindow) => {
    const devices = await callServer(server, 'listDevices');
    const isPaired = devices.some((device) => (device.appWindow ?? false) === appWindow);
    return isPaired ? server.url : (await callServer(server, 'createPairingCode', { appWindow })).link;
  };

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function openInAppWindow(pageFor: PageFor, choice: BrowserChoice, path: string): Promise<boolean> {
  if (choice === 'default' || whyNoDesktop()) return false;
  const browser = choice === 'automatic' ? findAppBrowser({ path }) : choice;
  if (!browser) return false;
  try {
    await openAppWindow(browser, await pageFor(true), path);
    return true;
  } catch (error) {
    console.error(`${reasonOf(error)}\nTrying the default browser.`);
    return false;
  }
}

/** The server keeps running when the page cannot be opened, so this only says why. */
export async function openPage(pageFor: PageFor, choice: BrowserChoice): Promise<void> {
  const path = process.env.PATH ?? '';
  if (await openInAppWindow(pageFor, choice, path)) return;
  const page = await pageFor(false);
  const desktop = systemDesktop({ path, nodePath: process.execPath });
  try {
    const reason = desktop.unavailable?.();
    if (reason) throw new Error(reason);
    await desktop.openLink(page);
  } catch (error) {
    console.error(`${reasonOf(error)}\nOpen this address yourself: ${page}`);
  }
}
