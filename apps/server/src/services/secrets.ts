import { readFileSync } from 'node:fs';
import type { HatstandApi } from '@hatstand/contract/api';
import { secretNameSchema } from '@hatstand/contract/schemas';
import { parseEnvFile } from '../core/env';
import { checkKey } from '../core/key-check';
import type { ServiceContext } from './context';

export type SecretService = Pick<HatstandApi, 'listSecretNames' | 'listKeys' | 'checkKey' | 'setKeyNote' | 'setSecret' | 'deleteSecret'>;

/** Saves the values of an env file the person chose as secrets of the client, and says how many. No file means the person changed their mind. */
export function importEnvFile({ secrets, emit }: Pick<ServiceContext, 'secrets' | 'emit'>, companyId: string, file: string | null): number {
  if (!file) return 0;
  const values = parseEnvFile(readFileSync(file, 'utf8'));
  secrets.merge(companyId, values);
  emit('state-changed', null);
  return Object.keys(values).length;
}

export function createSecretService({ secrets, emit, fetch }: Pick<ServiceContext, 'secrets' | 'emit' | 'fetch'>): SecretService {
  return {
    listSecretNames: async (companyId) => secrets.names(companyId),
    listKeys: async (companyId) => secrets.list(companyId),
    checkKey: async (companyId, name) => {
      secrets.recordCheck(companyId, name, await checkKey(name, secrets.read(companyId), fetch));
      emit('state-changed', null);
    },
    setKeyNote: async (companyId, name, note) => {
      secrets.setNote(companyId, name, note);
      emit('state-changed', null);
    },
    setSecret: async (companyId, name, value) => {
      secrets.merge(companyId, { [secretNameSchema.parse(name)]: value });
      emit('state-changed', null);
    },
    deleteSecret: async (companyId, name) => {
      secrets.remove(companyId, name);
      emit('state-changed', null);
    },
  };
}
