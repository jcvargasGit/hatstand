// The notices of this browser. They are off until the person turns them on here, because the browser asks for a permission.
import { useSyncExternalStore } from 'react';
import type { HatstandEvents } from '@hatstand/contract/api';

const CHOICE = 'hatstand.notifications';
const clicked = new Set<(taskId: string) => void>();
const listeners = new Set<() => void>();

const isSupported = () => 'Notification' in window;
const areOn = () => isSupported() && Notification.permission === 'granted' && localStorage.getItem(CHOICE) === 'on';

export type NotificationState = 'on' | 'off' | 'blocked' | 'unsupported';
function state(): NotificationState {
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
  return () => clicked.delete(listener);
}
