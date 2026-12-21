// Who can use the server: the paired devices, and the commands of the terminal.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { DeviceInfo, PairingInvite } from '@hatstand/contract/api';
import { HatstandError } from '../core/errors';
import type { DevicePort } from '../services/devices';
import { newToken, type Devices } from './devices';
import { PairingCodes, Tickets } from './one-use';

/** The commands of the terminal use a token of their own, which changes at each start. */
export const TERMINAL = 'terminal';

export type Access = ReturnType<typeof createAccess>;

type AccessDeps = {
  devices: Devices;
  /** The address that a new device opens. */
  pairingAddress(): string;
  currentDevice(): string | undefined;
  onRemoved(deviceId: string): void;
  now?: () => number;
};

const digest = (token: string) => createHash('sha256').update(token).digest();

export function createAccess({ devices, pairingAddress, currentDevice, onRemoved, now }: AccessDeps) {
  const terminalToken = newToken();
  const terminalDigest = digest(terminalToken);
  const tickets = new Tickets(now);
  const codes = new PairingCodes(now);

  const isStillAllowed = (deviceId: string) => deviceId === TERMINAL || devices.has(deviceId);

  const port: DevicePort = {
    list: (): DeviceInfo[] => devices.list().map((device) => ({ ...device, current: device.id === currentDevice() })),
    invite: (appWindow = false): PairingInvite => {
      const { code, expiresAt } = codes.issue({ by: currentDevice(), appWindow });
      // After #, so a browser never sends it and it reaches no log.
      return { code, expiresAt, link: `${pairingAddress()}/pair#${code}` };
    },
    remove: (deviceId) => {
      if (!devices.remove(deviceId)) throw new HatstandError('NOT_FOUND', 'This device is no longer in the list.');
      codes.cancelOf(deviceId);
      onRemoved(deviceId);
    },
  };

  return {
    terminalToken,
    port,
    pair(code: string, name: string): { token: string; deviceId: string } | 'wrong' | 'blocked' {
      const result = codes.use(code);
      return typeof result === 'string' ? result : devices.add(name, result.appWindow);
    },
    deviceOf(token: string | null): string | null {
      if (token === null) return null;
      return timingSafeEqual(digest(token), terminalDigest) ? TERMINAL : devices.find(token);
    },
    ticketFor: (deviceId: string) => tickets.issue(deviceId),
    useTicket(ticket: string | null): string | null {
      const deviceId = ticket === null ? null : tickets.use(ticket);
      return deviceId !== null && isStillAllowed(deviceId) ? deviceId : null;
    },
  };
}
