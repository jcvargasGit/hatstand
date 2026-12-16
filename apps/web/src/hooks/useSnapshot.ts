import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Snapshot } from '@hatstand/contract/api';
import { api } from '../lib/api';
import { oneAtATime } from '../lib/one-at-a-time';
import { withWrittenTexts, writtenTexts } from '../lib/task-text';

export function useSnapshot(): { snapshot: Snapshot | null; refresh: () => Promise<void> } {
  const [read, setRead] = useState<Snapshot | null>(null);
  const written = useSyncExternalStore(writtenTexts.subscribe, writtenTexts.read);
  const snapshot = useMemo(() => read && withWrittenTexts(read, written), [read, written]);

  const refresh = useMemo(
    () =>
      oneAtATime(() => writtenTexts.during(async () => setRead(await api.getSnapshot()))),
    [],
  );

  useEffect(() => {
    void refresh();
    const refreshOnFocus = () => void refresh();
    window.addEventListener('focus', refreshOnFocus);
    const stop = window.hatstand.on('state-changed', () => void refresh());
    return () => {
      window.removeEventListener('focus', refreshOnFocus);
      stop();
    };
  }, [refresh]);

  return { snapshot, refresh };
}
