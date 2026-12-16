// Puts the connection where the screens look for it. The Electron app of today brings its own.
import { createConnection, type ServerConnection, type Socket } from './client';
import { askForTicket } from './device';
import { pendingSaves } from './pending-saves';

const socketAddress = (ticket: string) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/socket?ticket=${encodeURIComponent(ticket)}`;

async function open(): Promise<Socket | null> {
  const ticket = await askForTicket();
  return ticket === null ? null : new WebSocket(socketAddress(ticket));
}

function wait(ms: number, then: () => void): () => void {
  const timer = setTimeout(then, ms);
  return () => clearTimeout(timer);
}

let current: ServerConnection | null = null;

/** Tells when the connection came back. In the Electron app of today it never goes away. */
export const onReconnected = (listener: () => void): (() => void) =>
  current?.onState((state) => {
    if (state === 'connected') listener();
  }) ?? (() => {});

export function connectToServer(): ServerConnection {
  const connection = createConnection({ open, wait });
  current = connection;
  connection.onState((state) => {
    if (state === 'connected') pendingSaves.retry();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') connection.tryNow();
  });
  window.addEventListener('online', () => connection.tryNow());
  window.addEventListener('beforeunload', (event) => {
    if (pendingSaves.waiting() > 0) event.preventDefault();
  });
  window.hatstand = connection;
  return connection;
}
