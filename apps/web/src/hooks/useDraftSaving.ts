import { useCallback, useEffect, useRef, useState } from 'react';
import { hasDraftText, type NewTaskDraft } from '@hatstand/contract/new-task-draft';
import { api } from '../lib/api';
import { saveText } from '../lib/connection/pending-saves';
import { holdPage } from '../lib/platform/platform';

export const DRAFT_SAVE_DELAY_MS = 500;

let forms = 0;
/** Each form has its own name, so a new one never takes the place of the text another left waiting for the connection. */
const nextFormName = () => `form ${(forms += 1)}`;

type DraftSaving = {
  /** The draft in the backlog this form is saved as, or null while it has none. */
  draftId: string | null;
  /** Saves what is pending now, and waits for it. For before the form moves somewhere else. */
  flush: () => Promise<string | null>;
  /** Stops saving, and waits for a save on its way. For when the draft is discarded. */
  stop: () => Promise<string | null>;
  /**
   * For when the form becomes a task: brings the draft it has up to date, so it is in the backlog of the
   * client now chosen, and stops saving. A form that has no draft yet gets none.
   */
  finish: () => Promise<string | null>;
  /** Saves again after a stop, such as when the task could not be created. */
  resume: () => void;
};

/**
 * Keeps the New task form in the backlog as a draft while the person writes, so leaving the form loses nothing.
 * It saves after a pause in the typing and when the form closes. With `enabled` false it does nothing,
 * as for a form opened from a backlog item, which already holds the text.
 */
export function useDraftSaving(form: NewTaskDraft, enabled: boolean): DraftSaving {
  const [draftId, setDraftId] = useState<string | null>(form.draftId ?? null);
  const id = useRef(draftId);
  const [name] = useState(nextFormName);
  const latest = useRef(form);
  const saved = useRef(form.draftId ? JSON.stringify({ ...form, draftId: undefined }) : null);
  const inFlight = useRef<Promise<unknown>>(Promise.resolve());
  const stopped = useRef(!enabled);
  const release = useRef(() => {});
  /** A form emptied again still has to leave the backlog, also when its first save has no answer yet. */
  const hadText = useRef(form.draftId !== undefined);
  latest.current = form;

  /** A save that does not wait for the connection fails without it, for when something else comes after. */
  const save = useCallback((waits = true): Promise<string | null> => {
    const next = inFlight.current.then(async () => {
      if (stopped.current) return id.current;
      const current = { ...latest.current, draftId: undefined };
      const text = JSON.stringify(current);
      if (text === saved.current || (!id.current && !hasDraftText(current))) return id.current;
      const send = () => api.saveTaskDraft(id.current, current);
      id.current = (await (waits ? saveText(`draft ${name}`, send) : send())) ?? null;
      saved.current = text;
      setDraftId(id.current);
      return id.current;
    });
    inFlight.current = next.catch(() => undefined);
    return next;
  }, [name]);

  const serialized = JSON.stringify({ ...form, draftId: undefined });
  useEffect(() => {
    hadText.current ||= hasDraftText(latest.current);
    if (stopped.current || serialized === saved.current || !hadText.current) return;
    const letGo = holdPage();
    release.current = letGo;
    const timer = setTimeout(() => void save().then(letGo, () => undefined), DRAFT_SAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      letGo();
    };
  }, [serialized, save]);

  useEffect(
    () => () => {
      void save().catch(() => undefined);
    },
    [save],
  );

  const stop = useCallback(async () => {
    stopped.current = true;
    release.current();
    await inFlight.current;
    return id.current;
  }, []);

  const finish = useCallback(async () => {
    await inFlight.current;
    const current = id.current ? await save(false) : null;
    stopped.current = true;
    release.current();
    return current;
  }, [save]);

  const resume = useCallback(() => {
    stopped.current = !enabled;
  }, [enabled]);

  return { draftId, flush: () => save(false), stop, finish, resume };
}
