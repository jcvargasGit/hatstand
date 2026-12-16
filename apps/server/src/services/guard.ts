import type { HatstandApi } from '@hatstand/contract/api';
import type { Company } from '@hatstand/contract/schemas';
import { refuseInSafeMode } from '../core/safe-mode';
import { guardStatus, installGuard, refreshFingerprints, removeControlRepoHooks } from '../core/guard/service';
import type { ServiceContext } from './context';

/** The commit protection other services keep up to date when they change what a client owns. */
export type RepoProtection = {
  /** Takes the commit check out of the control repositories of a client that no other client works in. */
  clearControlRepoHooks(company: Company): string[];
  /** Lets the commit check know the latest knowledge and secrets of a client. */
  refreshFingerprints(company: Company): void;
  /** refreshFingerprints for every client. One client failing does not stop the others. */
  refreshAllFingerprints(): void;
};

export function createRepoProtection({ store, paths, secrets, safeMode }: Pick<ServiceContext, 'store' | 'paths' | 'secrets' | 'safeMode'>): RepoProtection {
  // While the keys are closed the check keeps what it knows. Writing it again without them would let a key through.
  const refresh = (company: Company) => {
    if (secrets.isOpen(company.id)) refreshFingerprints(paths, company, secrets.read(company.id));
  };
  return {
    clearControlRepoHooks: (company) => safeMode ? [] : removeControlRepoHooks(company, store.listCompanies().filter((other) => other.id !== company.id)),
    refreshFingerprints: refresh,
    refreshAllFingerprints: () => {
      for (const company of store.listCompanies()) {
        try {
          refresh(company);
        } catch (error) {
          console.error(`Commit protection could not be updated for ${company.id}.`, error);
        }
      }
    },
  };
}

export type GuardService = Pick<HatstandApi, 'guardStatus' | 'installGuard' | 'refreshProtection'>;

export function createGuardService({ store, paths, secrets, tools, emit, safeMode, lanes }: ServiceContext, { protection }: { protection: Pick<RepoProtection, 'clearControlRepoHooks' | 'refreshAllFingerprints'> }): GuardService {
  return {
    guardStatus: async (companyId) => {
      const company = store.readCompany(companyId);
      const status = guardStatus(company);
      const protectedPaths = status.filter((repo) => repo.state === 'protected').map((repo) => repo.path);
      if ([...protectedPaths].sort().join('\n') !== [...company.protectedPaths].sort().join('\n')) {
        store.saveCompany({ ...company, protectedPaths });
        emit('state-changed', null);
      }
      return status;
    },
    installGuard: async (companyId, keepExistingHooks = []) => {
      refuseInSafeMode(safeMode);
      return lanes.forClient(companyId, () => {
        const company = store.readCompany(companyId);
        protection.clearControlRepoHooks(company);
        const report = installGuard(paths, company, secrets.read(companyId), tools.nodePath, keepExistingHooks);
        store.saveCompany({ ...company, protectedPaths: report.installed });
        emit('state-changed', null);
        return report;
      });
    },
    refreshProtection: async () => protection.refreshAllFingerprints(),
  };
}
