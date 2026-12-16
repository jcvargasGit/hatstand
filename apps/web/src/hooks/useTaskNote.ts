import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, errorMessage } from '../lib/api';
import { CallFailed } from '../lib/connection/call-failed';
import { noteConflicts, type NoteConflict } from '../lib/connection/note-conflicts';
import { saveText } from '../lib/connection/pending-saves';
import { holdPage } from '../lib/platform/platform';

const SAVE_DELAY_MS = 500;

export type TaskNoteState = {
  initialNote: string | null;
  error: string | null;
  /** The note changed on another device too, and the person has to choose. */
  conflict: NoteConflict | null;
  change: (note: string) => void;
  flush: () => void;
  choose: (note: string) => void;
};

const isConflict = (error: unknown) => error instanceof CallFailed && error.code === 'CONFLICT';

export function useTaskNote(taskId: string): TaskNoteState {
  const [initialNote, setInitialNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const conflict = useSyncExternalStore(noteConflicts.subscribe, () => noteConflicts.of(taskId));
  const unsaved = useRef<string | null>(null);
  /** The note the server had when this page last read or saved it. */
  const known = useRef<string | undefined>(undefined);
  const release = useRef<(() => void) | null>(null);
  const shownTask = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const note = unsaved.current;
    if (note === null) return;
    unsaved.current = null;
    const save = async () => {
      try {
        await api.saveTaskNote(taskId, note, known.current);
        known.current = note;
      } catch (caught) {
        if (!isConflict(caught)) throw caught;
        noteConflicts.add(taskId, { mine: note, theirs: await api.readTaskNote(taskId) });
      }
    };
    saveText(`note of ${taskId}`, save)
      .then(
        () => setError(null),
        (caught: unknown) => {
          setError(errorMessage(caught));
          // The note is still on the page, so it is saved again with the next change or on leaving.
          if (shownTask.current === taskId) unsaved.current ??= note;
        },
      )
      .finally(() => {
        if (unsaved.current !== null) return;
        release.current?.();
        release.current = null;
      });
  }, [taskId]);

  const change = useCallback(
    (note: string) => {
      unsaved.current = note;
      release.current ??= holdPage();
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  const choose = useCallback(
    (note: string) => {
      known.current = noteConflicts.of(taskId)?.theirs;
      unsaved.current = note;
      setInitialNote(note);
      noteConflicts.remove(taskId);
      flush();
    },
    [flush, taskId],
  );

  useEffect(() => {
    let active = true;
    shownTask.current = taskId;
    api.readTaskNote(taskId).then(
      (note) => {
        if (!active) return;
        known.current = note;
        setInitialNote(note);
      },
      (caught: unknown) => {
        if (active) setError(errorMessage(caught));
      },
    );
    return () => {
      active = false;
      shownTask.current = null;
      flush();
    };
  }, [taskId, flush]);

  return { initialNote, error, conflict, change, flush, choose };
}
