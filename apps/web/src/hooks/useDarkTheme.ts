import { useSyncExternalStore } from 'react';

const darkTheme = () => window.matchMedia?.('(prefers-color-scheme: dark)');

function subscribe(onChange: () => void): () => void {
  const query = darkTheme();
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

export const useDarkTheme = (): boolean => useSyncExternalStore(subscribe, () => darkTheme()?.matches ?? false);
