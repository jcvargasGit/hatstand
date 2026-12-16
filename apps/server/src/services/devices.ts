import type { DeviceInfo, HatstandApi, PairingInvite } from '@hatstand/contract/api';
import { HatstandError } from '../core/errors';

export type DeviceService = Pick<HatstandApi, 'listDevices' | 'createPairingCode' | 'removeDevice'>;

/** The devices that can use the server. The Electron app of today has none. */
export type DevicePort = {
  list(): DeviceInfo[];
  invite(): PairingInvite;
  remove(deviceId: string): void;
};

const noServer = (): never => {
  throw new HatstandError('NEEDS_INTERFACE', 'Only the Hatstand server has devices.');
};

export const NO_DEVICES: DevicePort = { list: noServer, invite: noServer, remove: noServer };

export function createDeviceService(devices: DevicePort): DeviceService {
  return {
    listDevices: async () => devices.list(),
    createPairingCode: async () => devices.invite(),
    removeDevice: async (deviceId) => devices.remove(deviceId),
  };
}
