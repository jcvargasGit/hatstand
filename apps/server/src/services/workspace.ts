import type { HatstandApi } from '@hatstand/contract/api';
import { listClientFiles } from '../core/client-files';
import { detectEditor } from '../core/editor';
import type { ReviewMonitor } from '../core/review-monitor';
import { searchWorkspace } from '../core/search';
import type { ServiceContext } from './context';

/** Reads across every client: what the interface draws, and what the search finds. */
export type WorkspaceService = Pick<HatstandApi, 'getSnapshot' | 'searchEverything' | 'detectEditor'>;

export function createWorkspaceService({ store, paths, tools }: ServiceContext, { reviews }: { reviews: Pick<ReviewMonitor, 'all'> }): WorkspaceService {
  return {
    detectEditor: async () => detectEditor(tools.path)?.name ?? null,
    getSnapshot: async () => ({ ...store.snapshot(), reviews: reviews.all() }),
    searchEverything: async (query) => {
      const companies = store.listCompanies();
      return searchWorkspace(query, {
        companies,
        tasks: companies.flatMap((company) => store.listTasks(company.id)),
        readNotes: (task) => store.readNotes(task),
        listFiles: (company) => listClientFiles(paths, company),
      });
    },
  };
}
