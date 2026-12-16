import type { Snapshot } from '@hatstand/contract/api';
import type { Task, TaskPatch } from '@hatstand/contract/schemas';
import { api } from './api';
import { saveText } from './connection/pending-saves';

type Texts = Pick<TaskPatch, 'title' | 'customTitle' | 'description'>;
type Written = { taskId: string; texts: Texts; isSaved: boolean };

const WRITTEN_FIELDS = new Set(['title', 'customTitle', 'description']);

/** What the person wrote and the snapshot does not have yet, from the oldest to the newest. */
let written: readonly Written[] = [];
const listeners = new Set<() => void>();
const keep = (next: readonly Written[]) => {
  written = next;
  listeners.forEach((listener) => listener());
};

export const writtenTexts = {
  read: () => written,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** Runs a read of the snapshot. Afterwards it has the texts that were saved before it was asked for. */
  async during(read: () => Promise<void>): Promise<void> {
    const saved = new Set(written.filter(({ isSaved }) => isSaved));
    await read();
    if (saved.size > 0) keep(written.filter((item) => !saved.has(item)));
  },
};

/** The snapshot with what the person wrote, so leaving a screen and coming back shows it also while it waits for the connection. */
export function withWrittenTexts(snapshot: Snapshot, items: readonly Written[]): Snapshot {
  if (items.length === 0) return snapshot;
  const textsOf = (taskId: string): Texts => Object.assign({}, ...items.filter((item) => item.taskId === taskId).map(({ texts }) => texts));
  return { ...snapshot, tasks: snapshot.tasks.map((task) => ({ ...task, ...textsOf(task.id) }) as Task) };
}

async function saveWritten(taskId: string, texts: Texts): Promise<Task> {
  const item: Written = { taskId, texts, isSaved: false };
  keep([...written, item]);
  try {
    const task = await saveText(`${Object.keys(texts).join(' and ')} of ${taskId}`, () => api.updateTask(taskId, texts));
    keep(written.map((other) => (other === item ? { ...item, isSaved: true } : other)));
    return task;
  } catch (error) {
    keep(written.filter((other) => other !== item));
    throw error;
  }
}

/** Changes a task. What the person wrote waits for the connection when it is lost; any other change is refused then. */
export function changeTask(taskId: string, patch: TaskPatch): Promise<Task> {
  const isWritten = Object.keys(patch).every((field) => WRITTEN_FIELDS.has(field));
  return isWritten ? saveWritten(taskId, patch) : api.updateTask(taskId, patch);
}
