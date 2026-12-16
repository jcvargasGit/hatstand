// The WebSocket: calls from the page, and events to it. Everything is checked before the connection opens.
import { STATUS_CODES, type IncomingMessage, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { clientMessageSchema, MAX_MESSAGE_BYTES } from '@hatstand/contract/protocol';
import type { Access } from '../security/access';
import type { Origins } from '../security/origins';
import type { Dispatch } from './dispatch';
import type { Hub } from './hub';

type SocketDeps = { origins(): Origins; access: Access; dispatch: Dispatch; hub: Hub; version: string };

const COMPRESS_OVER_BYTES = 1024;
const READS_OUTPUT = new Set(['readSessionOutput', 'readSessionBuffer']);

function refuseUpgrade(socket: Duplex, status: number): void {
  socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status] ?? ''}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function readMessage(data: RawData) {
  try {
    return clientMessageSchema.safeParse(JSON.parse(data.toString()));
  } catch {
    return null;
  }
}

export function acceptSockets(server: Server, { origins, access, dispatch, hub, version }: SocketDeps): void {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: { threshold: COMPRESS_OVER_BYTES } });

  const open = (socket: WebSocket, deviceId: string, local: boolean): void => {
    const connection = hub.add(socket, deviceId, local);
    connection.send({ type: 'welcome', version, local });
    // A message that is too large, or cut. The library closes the connection after this.
    socket.on('error', () => {});
    socket.on('message', (data) => {
      // A device that was removed can still send until its side closes.
      if (socket.readyState !== WebSocket.OPEN) return;
      const message = readMessage(data);
      if (!message?.success) {
        socket.close(1008, 'This message is not one of Hatstand.');
        return;
      }
      if (message.data.type === 'unwatch') {
        hub.unwatch(connection.id);
        return;
      }
      const { id, method, args } = message.data;
      const answering = dispatch(method, args, { deviceId, connectionId: connection.id, local });
      // Watches in the same turn in which the text was read, so nothing the terminal writes in between is lost.
      if (READS_OUTPUT.has(method) && typeof args.sessionId === 'string') hub.watch(connection.id, args.sessionId);
      void answering.then((answer) => connection.send({ type: 'result', id, ...answer }));
    });
  };

  server.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on('error', () => socket.destroy());
    const { host, origin } = request.headers;
    if (!origins().allowsHost(host)) return refuseUpgrade(socket, 421);
    const url = URL.parse(request.url ?? '/', origins().main);
    if (!url) return refuseUpgrade(socket, 400);
    if (url.pathname !== '/api/socket') return refuseUpgrade(socket, 404);
    if (!origins().allowsOrigin(origin)) return refuseUpgrade(socket, 403);
    const deviceId = access.useTicket(url.searchParams.get('ticket'));
    if (!deviceId) return refuseUpgrade(socket, 401);
    sockets.handleUpgrade(request, socket, head, (opened) => open(opened, deviceId, origins().isLocal(origin)));
  });
}
