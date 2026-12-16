// The commands of the terminal, and the address the server prints, always use this computer.
import { createServer, type Server } from 'node:http';

const REACHED_FROM_HERE = ['127.0.0.1', 'localhost', '0.0.0.0', '::'];

/** When the server listens only at the address of one network, this listens at 127.0.0.1 too. Gives back what closes it. */
export async function openLocalDoor(main: Server, host: string, port: number): Promise<() => void> {
  if (REACHED_FROM_HERE.includes(host)) return () => {};
  const door = createServer((request, response) => main.emit('request', request, response));
  door.on('upgrade', (request, socket, head) => main.emit('upgrade', request, socket, head));
  await new Promise<void>((resolve, reject) => door.once('error', reject).listen(port, '127.0.0.1', resolve));
  return () => {
    door.close();
    door.closeAllConnections();
  };
}
