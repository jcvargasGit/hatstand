import { useCallback, useState } from 'react';
import { errorMessage } from '../lib/api';

export function useAction(): {
  error: string | null;
  busy: boolean;
  /** Says whether the action worked. When it did not, `error` has the reason. */
  run: (action: () => Promise<void>) => Promise<boolean>;
} {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { error, busy, run };
}
