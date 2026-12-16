// The notices of this device. In a browser they are off until the person turns them on, because it asks for a permission.
import { useSyncExternalStore } from 'react';
import type { HatstandEvents } from '@hatstand/contract/api';
import { shell } from './shell';

const CHOICE = 'hatstand.notifications';
const clicked = new Set<(taskId: string) => void>();
const listeners = new Set<() => void>();

const isSupported = () => 'Notification' in window;
const areOn = () => isSupported() && Notification.permission === 'granted' && localStorage.getItem(CHOICE) === 'on';

/** `always` is the window of the desktop, which needs no permission. */
export type NotificationState = 'always' | 'on' | 'off' | 'blocked' | 'unsupported';
function state(): NotificationState {
  if (shell()) return 'always';
  if (!isSupported()) return 'unsupported';
  if (areOn()) return 'on';
  return Notification.permission === 'denied' ? 'blocked' : 'off';
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useNotificationState = (): NotificationState => useSyncExternalStore(subscribe, state);

export async function turnNotifications(on: boolean): Promise<void> {
  if (on && isSupported()) await Notification.requestPermission();
  localStorage.setItem(CHOICE, on ? 'on' : 'off');
  listeners.forEach((listener) => listener());
}

export function notify({ id, title, body, taskId }: HatstandEvents['notification']): void {
  const desktop = shell();
  if (desktop) return desktop.notify({ id, title, body, taskId });
  if (!areOn()) return;
  // Every tab gets the same notice with the same id, and the browser shows only one of them.
  const notice = new Notification(body, { body: title, tag: id });
  notice.onclick = () => {
    window.focus();
    notice.close();
    if (taskId) clicked.forEach((listener) => listener(taskId));
  };
}

export function onNotificationClick(listener: (taskId: string) => void): () => void {
  clicked.add(listener);
  const stopShell = shell()?.onNotificationClick(listener);
  return () => {
    clicked.delete(listener);
    stopShell?.();
  };
}

/** The icon of the desktop app shows how many sessions wait for an answer. A browser has no icon of its own. */
export const showWaitingCount = (count: number): void => shell()?.setWaitingCount(count);
