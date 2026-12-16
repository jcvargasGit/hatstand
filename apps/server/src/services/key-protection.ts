import type { HatstandApi } from '@hatstand/contract/api';
import { HatstandError } from '../core/errors';

export type KeyProtectionService = Pick<HatstandApi, 'keyProtection' | 'unlockKeys' | 'chooseKeyProtection'>;

/** What the server can do with the protection of the keys. The Electron app always uses the keychain. */
export type KeyProtectionPort = {
  status: HatstandApi['keyProtection'];
  unlock: HatstandApi['unlockKeys'];
  choose: HatstandApi['chooseKeyProtection'];
};

const onlyInServer = async (): Promise<never> => {
  throw new HatstandError('REFUSED', 'This app always protects the keys with the keychain of the computer.');
};

export const KEYCHAIN_OF_THE_APP: KeyProtectionPort = {
  status: async () => ({ protection: 'keychain', open: true, canUseKeychain: true }),
  unlock: onlyInServer,
  choose: onlyInServer,
};

export function createKeyProtectionService(port: KeyProtectionPort): KeyProtectionService {
  return {
    keyProtection: () => port.status(),
    unlockKeys: (passphrase) => port.unlock(passphrase),
    chooseKeyProtection: (protection, passphrase) => port.choose(protection, passphrase),
  };
}
