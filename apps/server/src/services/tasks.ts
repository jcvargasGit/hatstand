import { readFileSync } from 'node:fs';
import type { HatstandApi } from '@hatstand/contract/api';
import { parseIssueReference } from '@hatstand/contract/issue-reference';
import { taskPatchSchema, type Task, type TaskPatch } from '@hatstand/contract/schemas';
import { cascadedSubtasks, liveSubtaskRefusal, type EpicAction } from '@hatstand/contract/subtasks';
import type { DescriptionSuggester } from '../core/description-suggestion';
import type { SessionManager } from '../core/sessions';
import { changeTaskClient } from '../core/task-client';
import { createTaskWithGuide, makeTaskFromIdea, saveTaskDraft } from '../core/task-setup';
import { syncTrackers } from '../core/trackers/sync';
import type { CodeCopies } from './code-copies';
import { keyOfCaller, type ServiceContext } from './context';
import { HatstandError } from '../core/errors';

export type TaskService = Pick<
  HatstandApi,
  | 'createTask'
  | 'makeTask'
  | 'saveTaskDraft'
  | 'updateTask'
  | 'changeTaskClient'
  | 'linkTaskIssue'
  | 'unlinkTaskIssue'
  | 'deleteTask'
  | 'reorderTasks'
  | 'readNotes'
  | 'readTaskNote'
  | 'saveTaskNote'
  | 'listTaskOutputs'
  | 'readTaskOutput'
  | 'removeTaskCopies'
  | 'syncTrackers'
  | 'suggestDescription'
  | 'cancelDescriptionSuggestion'
  | 'descriptionInstructions'
>;

export type TaskServiceDeps = {
  sessions: Pick<SessionManager, 'hasLiveSession' | 'changeGuide'>;
  copies: CodeCopies;
  suggester: Pick<DescriptionSuggester, 'suggest' | 'cancel' | 'instructionsFor'>;
};

export function createTaskService({ store, paths, secrets, emit, fetch, lanes, callers }: ServiceContext, { sessions, copies, suggester }: TaskServiceDeps): TaskService {
  const inLaneOf = async <T>(taskId: string, work: () => Promise<T> | T): Promise<T> => lanes.forTask(store.findTask(taskId), work);

  /** The subtasks an action on an epic also changes. It throws when one of them has a running session, so a family never changes by halves. */
  const subtasksToChange = (action: EpicAction, epic: Task): Task[] => {
    const subtasks = cascadedSubtasks(action, epic.id, store.listTasks(epic.companyId));
    const live = subtasks.find((subtask) => sessions.hasLiveSession(subtask.id));
    if (live) throw new Error(liveSubtaskRefusal(action, live));
    return subtasks;
  };

  /** Closing or archiving an epic does the same to its subtasks. */
  const updateWithSubtasks = (taskId: string, input: TaskPatch): Task => {
    const patch = taskPatchSchema.parse(input);
    const before = store.findTask(taskId);
    const closes = patch.status === 'done' && before.status !== 'done';
    const archives = patch.archivedAt !== undefined && before.archivedAt === undefined;
    const toClose = closes ? subtasksToChange('close', before) : [];
    const toArchive = archives ? subtasksToChange('archive', before) : [];
    const updated = store.updateTask(taskId, patch);
    toClose.forEach((subtask) => store.updateTask(subtask.id, { status: 'done', boardLane: undefined }));
    toArchive.forEach((subtask) => store.updateTask(subtask.id, { archivedAt: patch.archivedAt }));
    return updated;
  };

  return {
    createTask: async (input) => createTaskWithGuide({ store, paths }, input),
    makeTask: async (taskId, setup) => {
      const task = makeTaskFromIdea({ store, paths, changeGuide: (id, guide) => sessions.changeGuide(id, guide) }, taskId, setup);
      emit('state-changed', null);
      return task;
    },
    saveTaskDraft: async (draftId, form) => {
      const saved = saveTaskDraft(store, draftId, form);
      emit('state-changed', null);
      return saved;
    },
    updateTask: async (taskId, patch) => updateWithSubtasks(taskId, patch),
    changeTaskClient: (taskId, companyId) =>
      inLaneOf(taskId, () =>
        lanes.together(`client ${companyId}`, () => {
          const result = changeTaskClient({ store, paths }, taskId, companyId);
          emit('state-changed', null);
          if (result.task.status !== 'idea') emit('task-created', { taskId: result.task.id, companyId });
          return result;
        }),
      ),
    linkTaskIssue: async (taskId, reference) => {
      const task = store.linkTaskSource(taskId, parseIssueReference(reference));
      emit('state-changed', null);
      return task;
    },
    unlinkTaskIssue: async (taskId) => {
      const task = store.linkTaskSource(taskId, undefined);
      emit('state-changed', null);
      return task;
    },
    deleteTask: (taskId) =>
      inLaneOf(taskId, async () => {
        if (sessions.hasLiveSession(taskId)) throw new Error('Stop the session before deleting this task.');
        const family = [...subtasksToChange('delete', store.findTask(taskId)).map((subtask) => subtask.id), taskId];
        for (const id of family) await copies.removeCopies(id, true);
        family.forEach((id) => store.deleteTask(id));
        emit('state-changed', null);
      }),
    reorderTasks: async (taskIds) => {
      taskIds.forEach((taskId, rank) => store.updateTask(taskId, { rank }));
      emit('state-changed', null);
    },
    readNotes: async (taskId) => store.readNotes(store.findTask(taskId)),
    readTaskNote: async (taskId) => store.findTask(taskId).note,
    saveTaskNote: async (taskId, note, expected) => {
      const now = store.findTask(taskId).note ?? '';
      // The same text twice is the same page repeating a save whose answer was lost.
      if (expected !== undefined && now !== expected && now !== note) throw new HatstandError('CONFLICT', 'This note also changed in another place.');
      store.saveTaskNote(taskId, note);
    },
    listTaskOutputs: async (taskId) => store.listTaskOutputs(store.findTask(taskId)),
    readTaskOutput: async (taskId, name) => readFileSync(store.taskOutputFile(store.findTask(taskId), name), 'utf8'),
    removeTaskCopies: (taskId) =>
      inLaneOf(taskId, async () => {
        if (sessions.hasLiveSession(taskId)) throw new Error('Stop the session before removing the copy of the code.');
        await copies.removeCopies(taskId, true);
        emit('state-changed', null);
      }),
    syncTrackers: async (companyId) => {
      const report = await syncTrackers(store, companyId, secrets.read(companyId), fetch, secrets);
      emit('state-changed', null);
      return report;
    },
    suggestDescription: async (request) => suggester.suggest({ ...request, key: keyOfCaller(callers, request.key) }),
    cancelDescriptionSuggestion: async (key) => suggester.cancel(keyOfCaller(callers, key)),
    descriptionInstructions: async (companyId, subdomainId) => suggester.instructionsFor(companyId, subdomainId),
  };
}
