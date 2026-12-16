// The connection of this page. Inside the Electron app of today there is none, because that app brings its own bridge.
import { createConnection, type ServerConnection, type Socket } from './client';
import { askForTicket } from './device';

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

export const serverConnection = (): ServerConnection | null => current;

export function openConnection(): ServerConnection {
  current = createConnection({ open, wait });
  window.hatstand = current;
  return current;
}

/** Tells when the connection came back. */
export const onReconnected = (listener: () => void): (() => void) =>
  current?.onState((state) => {
    if (state === 'connected') listener();
  }) ?? (() => {});
