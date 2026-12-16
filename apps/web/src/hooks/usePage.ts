import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Snapshot } from '@hatstand/contract/api';
import { navigation } from '../lib/navigation/history';
import { resolvePage, type Page } from '../lib/navigation/page';

/** The page to show, and why it is not the one of the address, when that one no longer exists. */
export function usePage(snapshot: Snapshot | null): { page: Page; missing: string | null; go: (page: Page) => void; replace: (page: Page) => void } {
  const { page: wanted } = useSyncExternalStore(navigation.subscribe, navigation.read);
  const [missing, setMissing] = useState<string | null>(null);
  const resolved = useMemo(() => (snapshot ? resolvePage(wanted, snapshot) : null), [wanted, snapshot]);

  const shown = useRef<Page | null>(null);

  useEffect(() => {
    if (!resolved) return;
    if (resolved.page === wanted) {
      shown.current = wanted;
      return;
    }
    // A task deleted while it was open needs no explanation, and its client is the nearest page.
    if (resolved.missing && wanted?.kind === 'task' && shown.current === wanted) {
      navigation.replace({ kind: 'today', companyId: wanted.companyId });
      return;
    }
    navigation.replace(resolved.page);
    setMissing(resolved.missing ?? null);
  }, [resolved, wanted]);

  const go = (page: Page) => {
    setMissing(null);
    navigation.go(page);
  };
  const replace = (page: Page) => {
    setMissing(null);
    navigation.replace(page);
  };
  return { page: resolved?.page ?? { kind: 'today', companyId: null }, missing, go, replace };
}
