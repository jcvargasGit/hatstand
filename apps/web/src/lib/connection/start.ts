// Connects the page with the server, and with what the browser tells.
import { api } from '../api';
import { notify } from '../platform/notifications';
import { askBeforeLeaving, ignoreDroppedFiles, learnFeatures } from '../platform/platform';
import type { ServerConnection } from './client';
import { openConnection } from './connect';
import { pendingSaves } from './pending-saves';

const PROTECTION_AT_MOST_EVERY_MS = 10_000;

/** The person may have changed a repository outside Hatstand, so its commit check is put back when they return. */
function protectOnReturn(): () => void {
  let last = 0;
  return () => {
    if (Date.now() - last < PROTECTION_AT_MOST_EVERY_MS) return;
    last = Date.now();
    void api.refreshProtection().catch(() => undefined);
  };
}

export function connectToServer(): ServerConnection {
  const connection = openConnection();
  const protect = protectOnReturn();
  connection.onState((state) => {
    if (state !== 'connected') return;
    // The address of the link that pairs, which is not a page. It also takes the code away from the address.
    if (location.pathname === '/pair') history.replaceState(null, '', '/');
    pendingSaves.retry();
    void api.computerFeatures().then(learnFeatures, () => undefined);
  });
  connection.on('notification', notify);
  pendingSaves.onWaiting((waiting) => askBeforeLeaving('unsaved-text', waiting > 0));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    connection.tryNow();
    if (connection.state() === 'connected') protect();
  });
  // Another tab of this browser was paired.
  window.addEventListener('storage', () => {
    if (connection.state() === 'not-allowed') connection.tryNow();
  });
  window.addEventListener('online', () => connection.tryNow());
  ignoreDroppedFiles();
  return connection;
}
