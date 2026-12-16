import type { HatstandApi } from '@hatstand/contract/api';

export type KeyProtectionService = Pick<HatstandApi, 'keyProtection' | 'unlockKeys' | 'chooseKeyProtection'>;

/** What the server can do with the protection of the keys. */
export type KeyProtectionPort = {
  status: HatstandApi['keyProtection'];
  unlock: HatstandApi['unlockKeys'];
  choose: HatstandApi['chooseKeyProtection'];
};

export function createKeyProtectionService(port: KeyProtectionPort): KeyProtectionService {
  return {
    keyProtection: () => port.status(),
    unlockKeys: (passphrase) => port.unlock(passphrase),
    chooseKeyProtection: (protection, passphrase) => port.choose(protection, passphrase),
  };
}
