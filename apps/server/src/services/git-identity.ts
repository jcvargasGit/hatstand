import type { HatstandApi } from '@hatstand/contract/api';
import { gitIdentityInputSchema } from '@hatstand/contract/schemas';
import { DEV_COPY_MESSAGE, isDevCopy } from '../core/dev-copy';
import { refuseInSafeMode } from '../core/safe-mode';
import { applyGitIdentity, gitIdentityStatus, previewGitIdentity } from '../core/git-identity';
import type { ServiceContext } from './context';

export type GitIdentityService = Pick<HatstandApi, 'gitIdentityStatus' | 'previewGitIdentity' | 'applyGitIdentity'>;

export function createGitIdentityService({ store, paths, tools, emit, userHome, safeMode, lanes }: ServiceContext): GitIdentityService {
  return {
    gitIdentityStatus: async (companyId) => gitIdentityStatus(store.readCompany(companyId), tools.path, userHome),
    previewGitIdentity: async (companyId, identity) => previewGitIdentity(store.readCompany(companyId), gitIdentityInputSchema.parse(identity), tools.path, userHome),
    applyGitIdentity: async (companyId, identity) => {
      refuseInSafeMode(safeMode);
      if (isDevCopy()) throw new Error(DEV_COPY_MESSAGE);
      const input = gitIdentityInputSchema.parse(identity);
      return lanes.alone('git identity', async () => {
        const company = await applyGitIdentity(store.readCompany(companyId), input, tools.path, paths.backupsDir, userHome);
        store.saveCompany(company);
        emit('state-changed', null);
        return gitIdentityStatus(company, tools.path, userHome);
      });
    },
  };
}
