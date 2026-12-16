import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { HatstandError } from '../core/errors';
import type { DataPaths } from '../core/paths';
import { seal, unseal } from '../core/sealing';
import { secretsSchema, type SecretVault } from '../core/secrets';
import { writePrivateFile } from '../core/store';
import type { Keyring } from './keyring';

const purposeOf = (companyId: string) => `hatstand keys of ${companyId}`;

/**
 * The keys of each client as the server keeps them. It never changes secrets.enc, the file of the Electron app.
 * While that file is there the client is closed for everybody except the command that moves its keys, also when some already arrived.
 * So a move that was cut never looks like a client with fewer keys.
 */
export function clientKeys(paths: DataPaths, keyring: Keyring, isMove: () => boolean): SecretVault {
  const isInElectron = (companyId: string) => existsSync(paths.secretsFile(companyId));
  const refuseElectronFile = (companyId: string) => {
    if (isInElectron(companyId) && !isMove()) throw new HatstandError('KEYS_LOCKED', 'The keys of this client are still in the desktop app. Bring them over first. See "The real data" in specs/001-monorepo-and-server.md.');
  };
  return {
    isOpen: (companyId) => !isInElectron(companyId) && (keyring.isOpen() || !existsSync(paths.sealedKeysFile(companyId))),
    prepare: async (companyId) => {
      refuseElectronFile(companyId);
      await keyring.prepare();
    },
    read: (companyId) => {
      refuseElectronFile(companyId);
      const file = paths.sealedKeysFile(companyId);
      if (!existsSync(file)) return {};
      const key = keyring.key();
      try {
        return secretsSchema.parse(JSON.parse(unseal(key, readFileSync(file), purposeOf(companyId)).toString('utf8')));
      } catch {
        throw new HatstandError('REFUSED', `The file with the keys of this client is damaged: ${file}. Hatstand left it as it is.`);
      }
    },
    write: (companyId, values) => {
      refuseElectronFile(companyId);
      const file = paths.sealedKeysFile(companyId);
      // With no file, a client with no keys is known also while the keys are closed.
      if (Object.keys(values).length === 0) rmSync(file, { force: true });
      else writePrivateFile(file, seal(keyring.key(), Buffer.from(JSON.stringify(values)), purposeOf(companyId)));
    },
  };
}

export function hasSealedKeys(paths: DataPaths): boolean {
  return existsSync(paths.companiesDir) && readdirSync(paths.companiesDir).some((companyId) => existsSync(paths.sealedKeysFile(companyId)));
}
