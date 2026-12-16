// The open connections, and who receives each event.
import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import type { HatstandEvents } from '@hatstand/contract/api';
import { DEVICE_REMOVED, MAX_MESSAGE_BYTES, type ServerMessage } from '@hatstand/contract/protocol';
import { currentCaller } from './caller';

const PING_MS = 30_000;
const JOIN_MS = 50;
const MISSED_PINGS = 2;
const GOODBYE_MS = 1000;

/** Says goodbye, and does not wait for a page that never answers. */
function shut(socket: WebSocket, code: number, reason: string): void {
  socket.close(code, reason);
  setTimeout(() => socket.terminate(), GOODBYE_MS).unref();
}

type Connection = { id: string; deviceId: string; local: boolean; socket: WebSocket; watching: Set<string>; missedPings: number; changed: NodeJS.Timeout | null };

export type Hub = ReturnType<typeof createHub>;

export function createHub({ onAlive, pingMs = PING_MS }: { onAlive(deviceId: string): void; pingMs?: number }) {
  const connections = new Map<string, Connection>();

  const send = (connection: Connection, message: ServerMessage): void => {
    if (connection.socket.readyState !== WebSocket.OPEN) return;
    // A device that reads too slowly would fill the memory of the server. It connects again and catches up.
    if (connection.socket.bufferedAmount > MAX_MESSAGE_BYTES) {
      connection.socket.terminate();
      return;
    }
    connection.socket.send(JSON.stringify(message));
  };

  const sendChanged = (connection: Connection): void => {
    connection.changed ??= setTimeout(() => {
      connection.changed = null;
      send(connection, { type: 'event', event: 'state-changed', payload: null });
    }, JOIN_MS);
  };

  const receivers = <E extends keyof HatstandEvents>(event: E, payload: HatstandEvents[E]): Connection[] => {
    const all = [...connections.values()];
    if (event === 'session-data' || event === 'session-size') return all.filter((connection) => connection.watching.has((payload as { sessionId: string }).sessionId));
    const caller = currentCaller();
    if (event === 'task-created' && caller) return all.filter((connection) => connection.deviceId === caller.deviceId);
    return all;
  };

  const remove = (connection: Connection): void => {
    if (connection.changed) clearTimeout(connection.changed);
    connections.delete(connection.id);
  };

  const ping = setInterval(() => {
    for (const connection of connections.values()) {
      if (connection.missedPings >= MISSED_PINGS) {
        connection.socket.terminate();
        continue;
      }
      connection.missedPings += 1;
      connection.socket.ping();
    }
  }, pingMs);
  ping.unref();

  return {
    add(socket: WebSocket, deviceId: string, local: boolean): { id: string; send(message: ServerMessage): void } {
      const connection: Connection = { id: randomUUID(), deviceId, local, socket, watching: new Set(), missedPings: 0, changed: null };
      connections.set(connection.id, connection);
      socket.on('pong', () => {
        connection.missedPings = 0;
        onAlive(deviceId);
      });
      socket.on('close', () => remove(connection));
      return { id: connection.id, send: (message) => send(connection, message) };
    },
    emit<E extends keyof HatstandEvents>(event: E, payload: HatstandEvents[E]): void {
      for (const connection of receivers(event, payload)) {
        if (event === 'state-changed') sendChanged(connection);
        else send(connection, { type: 'event', event, payload });
      }
    },
    /** From now on this connection receives what the terminal of a session writes. */
    watch(connectionId: string, sessionId: string): void {
      connections.get(connectionId)?.watching.add(sessionId);
    },
    unwatch(connectionId: string): void {
      connections.get(connectionId)?.watching.clear();
    },
    closeDevice(deviceId: string): void {
      for (const connection of connections.values()) if (connection.deviceId === deviceId) shut(connection.socket, DEVICE_REMOVED, 'This device was removed.');
    },
    closeAll(): void {
      clearInterval(ping);
      for (const connection of connections.values()) {
        shut(connection.socket, 1001, 'The server is closing.');
        remove(connection);
      }
    },
    isConnected: (connectionId: string) => connections.has(connectionId),
    count: () => connections.size,
  };
}
