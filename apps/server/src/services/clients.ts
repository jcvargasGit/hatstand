import { existsSync } from 'node:fs';
import type { HatstandApi } from '@hatstand/contract/api';
import { removeClient } from '../core/client-removal';
import { openClientWorkspace } from '../core/editor';
import { recordToolWrites } from '../core/outside-changes';
import { prepareCloneDir } from '../core/paths';
import { downloadPhoto } from '../core/photos';
import type { SessionManager } from '../core/sessions';
import { defaultClientFolder } from '../core/task-folders';
import type { CodeCopies } from './code-copies';
import type { ServiceContext } from './context';
import { renamedAreas } from '@hatstand/contract/areas';

export type ClientService = Pick<
  HatstandApi,
  | 'createCompany'
  | 'saveCompany'
  | 'setClientPhoto'
  | 'removeClientPhoto'
  | 'readClientPhoto'
  | 'resetClientFolder'
  | 'archiveClient'
  | 'restoreClient'
  | 'removeClient'
  | 'openClientInEditor'
  | 'createArea'
  | 'deleteArea'
>;

export type ClientServiceDeps = {
  sessions: Pick<SessionManager, 'hasLiveClientSession' | 'hasLiveSession'>;
  copies: CodeCopies;
};

export function createClientService({ store, paths, tools, emit, userHome, fetch, safeMode, lanes }: ServiceContext, { sessions, copies }: ClientServiceDeps): ClientService {
  return {
    createCompany: async (name, color, origin) => store.createCompany(name, color, origin),
    saveCompany: async (company) => {
      const saved = store.listCompanies().find((item) => item.id === company.id);
      const renamed = renamedAreas(saved?.subdomains ?? [], company.subdomains);
      if (renamed.length === 0) return store.saveCompany(company);
      for (const task of store.listTasks(company.id)) {
        const area = renamed.find((item) => item.id === task.subdomainId);
        if (!area) continue;
        if (sessions.hasLiveSession(task.id)) throw new Error(`Stop the sessions of ${saved?.subdomains.find((item) => item.id === area.id)?.name ?? area.name} before renaming it. Its folder is renamed too.`);
        recordToolWrites(paths, task.id, store.listSessions().filter((session) => session.taskId === task.id).map((session) => session.id));
      }
      const result = store.saveCompany(company);
      emit('state-changed', null);
      return result;
    },
    setClientPhoto: async (companyId, link) => store.saveCompanyPhoto(companyId, link, await downloadPhoto(link, fetch)),
    removeClientPhoto: async (companyId) => store.removeCompanyPhoto(companyId),
    readClientPhoto: async (companyId) => store.readCompanyPhoto(companyId),
    resetClientFolder: async (companyId) => {
      const company = store.readCompany(companyId);
      const target = defaultClientFolder(company, userHome);
      store.saveCompany({ ...company, rootDir: existsSync(target) ? target : prepareCloneDir(target, paths.home, userHome) });
      emit('state-changed', null);
    },
    archiveClient: async (companyId) => {
      if (sessions.hasLiveClientSession(companyId)) throw new Error('Stop this client\'s sessions before archiving it.');
      store.saveCompany({ ...store.readCompany(companyId), archivedAt: new Date().toISOString() });
      emit('state-changed', null);
    },
    restoreClient: async (companyId) => {
      store.saveCompany({ ...store.readCompany(companyId), archivedAt: undefined });
      emit('state-changed', null);
    },
    removeClient: (companyId, deleteFiles) =>
      lanes.forClient(companyId, async () => {
        if (sessions.hasLiveClientSession(companyId)) throw new Error('Stop this client\'s sessions before removing it.');
        for (const task of store.listTasks(companyId)) await copies.removeCopies(task.id, true);
        const report = removeClient(store, paths, companyId, deleteFiles, safeMode ? { removeHook: () => false } : {});
        emit('state-changed', null);
        return report;
      }),
    openClientInEditor: async (companyId) => {
      store.ensureClientFolders(companyId);
      return openClientWorkspace(paths, store.readCompany(companyId), tools.path);
    },
    createArea: async (companyId, name) => {
      const area = store.createArea(companyId, name);
      emit('state-changed', null);
      return area;
    },
    deleteArea: async (companyId, areaId) => {
      store.deleteArea(companyId, areaId);
      emit('state-changed', null);
    },
  };
}
