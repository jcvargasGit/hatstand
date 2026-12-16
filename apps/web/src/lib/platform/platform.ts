// What this device can do. The screens ask here, and never which program shows them.
import { useSyncExternalStore } from 'react';
import type { ComputerFeatures } from '@hatstand/contract/api';
import { api } from '../api';
import { serverConnection } from '../connection/connect';
import { isMac, shortcutLabel } from '../shortcuts';

/** `system-dialogs` is only for the Electron app of today, and goes away with it. */
export type Capability = 'open-on-server' | 'reserved-shortcuts' | 'server-is-here' | 'system-dialogs';

let features: ComputerFeatures | null = null;
const listeners = new Set<() => void>();

export function learnFeatures(read: ComputerFeatures): void {
  features = read;
  listeners.forEach((listener) => listener());
}

export function can(capability: Capability): boolean {
  const connection = serverConnection();
  // With no connection of its own, the page is inside the Electron app of today, which can do everything.
  if (!connection) return true;
  if (capability === 'server-is-here') return connection.server()?.local ?? false;
  if (capability === 'open-on-server') return can('server-is-here') && (features?.desktopSession.ok ?? true);
  return false;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useCan = (capability: Capability): boolean => useSyncExternalStore(subscribe, () => can(capability));

export async function openLink(url: string): Promise<void> {
  if (can('system-dialogs')) await api.openLink(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

export const copyText = (text: string): Promise<void> => navigator.clipboard.writeText(text);

export type LeavingReason = 'unsaved-text' | 'note-conflict' | 'terminal';
const reasons = new Set<LeavingReason>();
const ask = (event: BeforeUnloadEvent) => event.preventDefault();

/** Asks before the tab closes while some reason is on. */
export function askBeforeLeaving(reason: LeavingReason, on: boolean): void {
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  if (reasons.size > 0) window.addEventListener('beforeunload', ask);
  else window.removeEventListener('beforeunload', ask);
}

/** The shortcut of New task opens a window of the browser, so a browser does not offer it. */
export const newTaskShortcut = (): string | undefined => (can('reserved-shortcuts') ? shortcutLabel('N') : undefined);

/** Outside macOS, Ctrl+W deletes a word for the agent and closes the tab of a browser. */
export const terminalKeysCloseTheTab = () => !isMac() && !can('reserved-shortcuts');

const OPENED = 'hatstand.opened-drafts';
const openedDrafts = (): string[] => JSON.parse(sessionStorage.getItem(OPENED) ?? '[]') as string[];
const rememberDraft = (draftId: string) => sessionStorage.setItem(OPENED, JSON.stringify([...openedDrafts(), draftId].slice(-20)));

/** Every tab hears that a task was created, and only the one that opened its form shows it. */
export const openedHere = (draftId: string | undefined): boolean => draftId === undefined || openedDrafts().includes(draftId);

/** A tab for a task being written. It opens at once, because a browser blocks a tab that opens after a wait. */
export async function openDraftTab(saveDraft: () => Promise<string>, addressOfDraft: (draftId: string) => string): Promise<void> {
  if (can('system-dialogs')) {
    rememberDraft(await saveDraft());
    return;
  }
  const tab = window.open('about:blank', '_blank');
  if (!tab) throw new Error('The browser blocked the new tab. Allow new tabs for this page, and try again.');
  try {
    const draftId = await saveDraft();
    rememberDraft(draftId);
    tab.location.href = new URL(addressOfDraft(draftId), location.origin).href;
  } catch (error) {
    tab.close();
    throw error;
  }
}

/** A file dropped where nothing takes it would open in the browser in place of Hatstand. */
export function ignoreDroppedFiles(): void {
  for (const name of ['dragover', 'drop'] as const) {
    window.addEventListener(name, (event) => {
      if (!event.defaultPrevented && event.dataTransfer?.types.includes('Files')) event.preventDefault();
    });
  }
}
