import type { RunInfo } from '../run-info';
import { callServer } from './running';

export const tokenCommand = (server: RunInfo): string => server.token;

export async function pairCommand(server: RunInfo): Promise<string> {
  const { link, code } = await callServer(server, 'createPairingCode');
  return `Open this link in the new device. It works once, for 5 minutes:\n  ${link}\nOr write this code on its page: ${code}`;
}

const REMOVE_USAGE = 'To remove one: pnpm server:devices remove <id>';

export async function devicesCommand(server: RunInfo, [action, deviceId]: string[]): Promise<string> {
  if (action === 'remove' && deviceId) {
    await callServer(server, 'removeDevice', { deviceId });
    return 'Removed. That device has no access now.';
  }
  if (action !== undefined) throw new Error(REMOVE_USAGE);
  const devices = await callServer(server, 'listDevices');
  if (devices.length === 0) return 'No device is paired. Add one with: pnpm server:pair';
  return [...devices.map(({ id, name, lastUsedAt }) => `${id}  ${name}, last used ${lastUsedAt.slice(0, 16).replace('T', ' ')}`), REMOVE_USAGE].join('\n');
}
