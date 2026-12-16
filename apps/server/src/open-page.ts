// Opens Hatstand in the browser of this computer, for "pnpm hatstand".
import { callServer } from './cli/running';
import { systemDesktop } from './platform/system-apps';
import type { RunInfo } from './run-info';

/** A browser can enter without a code only after a device was paired. */
export async function pageOf(server: RunInfo): Promise<string> {
  const devices = await callServer(server, 'listDevices');
  return devices.length > 0 ? server.url : (await callServer(server, 'createPairingCode')).link;
}

/** The server keeps running when the page cannot be opened, so this only says why. */
export async function openPage(page: string): Promise<void> {
  const desktop = systemDesktop({ path: process.env.PATH ?? '', nodePath: process.execPath });
  try {
    const reason = desktop.unavailable?.();
    if (reason) throw new Error(reason);
    await desktop.openLink(page);
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}\nOpen this address yourself: ${page}`);
  }
}
