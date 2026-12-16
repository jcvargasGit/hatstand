import { randomUUID } from 'node:crypto';
import type { DraftKeeper } from '../core/draft-files';
import type { HatstandApi } from '@hatstand/contract/api';
import { newTaskDraftSchema, type NewTaskDraft } from '@hatstand/contract/new-task-draft';
import type { ServiceContext } from './context';

export type NewTaskDraftService = Pick<HatstandApi, 'openNewTaskWindow' | 'readNewTaskDraft' | 'saveNewTaskDraft' | 'finishNewTaskWindow'>;

/** Tasks being written in a tab of their own. The page opens the tab, and the draft is kept here, so reloading it loses nothing. */
export function createNewTaskDraftService({ store, emit }: Pick<ServiceContext, 'store' | 'emit'>, { drafts = new Map<string, NewTaskDraft>() }: { drafts?: DraftKeeper }): NewTaskDraftService {
  return {
    openNewTaskWindow: async (draft) => {
      const parsed = newTaskDraftSchema.parse(draft);
      const draftId = randomUUID();
      drafts.set(draftId, parsed);
      return draftId;
    },
    readNewTaskDraft: async (draftId) => drafts.get(draftId) ?? null,
    saveNewTaskDraft: async (draftId, draft) => {
      if (drafts.has(draftId)) drafts.set(draftId, newTaskDraftSchema.parse(draft));
    },
    finishNewTaskWindow: async (draftId, taskId) => {
      const task = store.findTask(taskId);
      emit('state-changed', null);
      emit('task-created', { taskId: task.id, companyId: task.companyId, draftId });
      drafts.delete(draftId);
    },
  };
}
