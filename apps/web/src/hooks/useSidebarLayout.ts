import { useEffect, useState } from 'react';
import { isCommandKey } from '../lib/shortcuts';
import { clampSidebarWidth, SIDEBAR_DEFAULT_WIDTH } from '../lib/sidebar-width';

const STORAGE_KEY = 'hatstand.sidebar';

type Stored = { collapsed: boolean; closedClients: string[]; closedEpics: string[]; needsYouHidden: boolean; width: number };

const idsIn = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
const toggled = (ids: string[], id: string): string[] => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);

function readStored(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const value = (parsed ?? {}) as Partial<Stored>;
    return {
      collapsed: value.collapsed === true,
      closedClients: idsIn(value.closedClients),
      closedEpics: idsIn(value.closedEpics),
      needsYouHidden: value.needsYouHidden === true,
      width: clampSidebarWidth(value.width),
    };
  } catch {
    return { collapsed: false, closedClients: [], closedEpics: [], needsYouHidden: false, width: SIDEBAR_DEFAULT_WIDTH };
  }
}

export type SidebarLayout = Stored & {
  toggleCollapsed: () => void;
  toggleClient: (companyId: string) => void;
  /** Folds or unfolds the Epics of a client. */
  toggleEpics: (companyId: string) => void;
  openClient: (companyId: string) => void;
  toggleNeedsYou: () => void;
  setWidth: (width: number) => void;
  resetWidth: () => void;
};

export function useSidebarLayout(): SidebarLayout {
  const [state, setState] = useState(readStored);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      return;
    }
  }, [state]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isCommandKey(event) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        setState((current) => ({ ...current, collapsed: !current.collapsed }));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return {
    ...state,
    toggleCollapsed: () => setState((current) => ({ ...current, collapsed: !current.collapsed })),
    toggleClient: (companyId) => setState((current) => ({ ...current, closedClients: toggled(current.closedClients, companyId) })),
    toggleEpics: (companyId) => setState((current) => ({ ...current, closedEpics: toggled(current.closedEpics, companyId) })),
    openClient: (companyId) =>
      setState((current) => ({ ...current, closedClients: current.closedClients.filter((id) => id !== companyId) })),
    toggleNeedsYou: () => setState((current) => ({ ...current, needsYouHidden: !current.needsYouHidden })),
    setWidth: (width) => setState((current) => ({ ...current, width: clampSidebarWidth(width) })),
    resetWidth: () => setState((current) => ({ ...current, width: SIDEBAR_DEFAULT_WIDTH })),
  };
}
