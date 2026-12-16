// A note that changed on another device while this page had one not saved. Both texts stay here until the person chooses.
import { askBeforeLeaving } from '../platform/platform';

export type NoteConflict = { mine: string; theirs: string };

const conflicts = new Map<string, NoteConflict>();
const listeners = new Set<() => void>();
const tell = () => {
  askBeforeLeaving('note-conflict', conflicts.size > 0);
  listeners.forEach((listener) => listener());
};

export const noteConflicts = {
  of: (taskId: string): NoteConflict | null => conflicts.get(taskId) ?? null,
  add: (taskId: string, conflict: NoteConflict) => {
    conflicts.set(taskId, conflict);
    tell();
  },
  remove: (taskId: string) => {
    conflicts.delete(taskId);
    tell();
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
