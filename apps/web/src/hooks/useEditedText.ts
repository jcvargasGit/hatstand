import { useCallback, useEffect, useRef, useState } from 'react';
import { holdPage } from '../lib/platform/platform';

type EditedText = {
  text: string;
  change: (text: string) => void;
  /** For when the person leaves the field. It saves only what they wrote, and never a text that only got old. */
  commit: () => void;
};

/**
 * A text the person can edit. `save` says whether it was saved. A text that was refused stays in its field, and is saved again on leaving it.
 * While nobody edits it, it shows what is saved, also when another tab or device changed it.
 */
export function useEditedText(saved: string, save: (text: string) => Promise<boolean>): EditedText {
  const [shown, setShown] = useState<string | null>(null);
  const unsaved = useRef<string | null>(null);
  const latest = useRef({ saved, save });
  latest.current = { saved, save };

  const change = useCallback((text: string) => {
    unsaved.current = text;
    setShown(text);
  }, []);

  const commit = useCallback(() => {
    const text = unsaved.current;
    if (text === null) return;
    unsaved.current = null;
    const showSaved = () => {
      if (unsaved.current === null) setShown(null);
    };
    if (text === latest.current.saved) showSaved();
    else {
      void latest.current.save(text).then((isSaved) => {
        if (isSaved) showSaved();
        else unsaved.current ??= text;
      });
    }
  }, []);

  useEffect(() => commit, [commit]);

  const isUnsaved = shown !== null && shown !== saved;
  useEffect(() => (isUnsaved ? holdPage() : undefined), [isUnsaved]);

  return { text: shown ?? saved, change, commit };
}
