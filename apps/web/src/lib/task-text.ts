import type { Task, TaskPatch } from '@hatstand/contract/schemas';
import { api } from './api';
import { saveText } from './connection/pending-saves';

const WRITTEN_FIELDS = new Set(['title', 'customTitle', 'description']);

/** Changes a task. What the person wrote waits for the connection when it is lost; any other change is refused then. */
export function changeTask(taskId: string, patch: TaskPatch): Promise<Task> {
  const fields = Object.keys(patch);
  const save = () => api.updateTask(taskId, patch);
  return fields.every((field) => WRITTEN_FIELDS.has(field)) ? saveText(`${fields.join(' and ')} of ${taskId}`, save) : save();
}
