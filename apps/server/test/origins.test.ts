import { request } from 'node:http';
import { connect } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { openConnection, startTestServer, stopServers, type TestServer } from './helpers/server';

afterEach(stopServers);

const ticketOf = async (server: TestServer) => {
  const response = await fetch(`${server.url}/api/auth/ticket`, { method: 'POST', headers: { authorization: `Bearer ${server.token}` } });
  return ((await response.json()) as { ticket: string }).ticket;
};

/** Asks to open the WebSocket with the exact headers given, and says what the server answered. */
function upgrade(server: TestServer, { origin, host, ticket }: { origin?: string; host?: string; ticket?: string }): Promise<number> {
  const { port } = new URL(server.url);
  return new Promise((resolve, reject) => {
    const asking = request({
      host: '127.0.0.1',
      port,
      path: `/api/socket${ticket ? `?ticket=${ticket}` : ''}`,
      headers: {
        host: host ?? `127.0.0.1:${port}`,
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-version': '13',
        'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
        ...(origin === undefined ? {} : { origin }),
      },
    });
    asking.on('response', (response) => resolve(response.statusCode ?? 0));
    asking.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve(response.statusCode ?? 0);
    });
    asking.on('error', reject);
    asking.end();
  });
}

describe('opening the WebSocket', () => {
  const cases: [string, (url: URL) => { origin?: string; host?: string }, number][] = [
    ['another web site', () => ({ origin: 'https://evil.example.com' }), 403],
    ['the same computer, another port', () => ({ origin: 'http://127.0.0.1:1' }), 403],
    ['a name that starts like ours', ({ port }) => ({ origin: `http://127.0.0.1.example.com:${port}` }), 403],
    ['https instead of http', ({ host }) => ({ origin: `https://${host}` }), 403],
    ['null, as a hidden frame sends', () => ({ origin: 'null' }), 403],
    ['no origin', () => ({}), 403],
    ['the right origin and an unknown host', ({ origin }) => ({ origin, host: 'hatstand.example.com' }), 421],
    ['the right origin, by number', ({ origin }) => ({ origin }), 101],
    ['the right origin, by name', ({ port }) => ({ origin: `http://localhost:${port}`, host: `localhost:${port}` }), 101],
  ];
  it.each(cases)('with a valid ticket, from %s', async (_name, headers, status) => {
    const server = await startTestServer();
    expect(await upgrade(server, { ...headers(new URL(server.url)), ticket: await ticketOf(server) })).toBe(status);
  });

  it('needs a ticket, which works once', async () => {
    const server = await startTestServer();
    const origin = server.url;
    expect(await upgrade(server, { origin })).toBe(401);
    expect(await upgrade(server, { origin, ticket: 'invented' })).toBe(401);
    const ticket = await ticketOf(server);
    expect(await upgrade(server, { origin, ticket })).toBe(101);
    expect(await upgrade(server, { origin, ticket })).toBe(401);
  });

  it('accepts an https address the person added, and says it is not this computer', async () => {
    const server = await startTestServer({ settings: { origins: ['https://hatstand.example.com'] } });
    expect(await upgrade(server, { origin: 'https://hatstand.example.com', host: 'hatstand.example.com', ticket: await ticketOf(server) })).toBe(101);
    const address = `${server.url.replace('http', 'ws')}/api/socket?ticket=`;
    const away = await openConnection(address + (await ticketOf(server)), 'https://hatstand.example.com');
    expect(away.welcome).toMatchObject({ type: 'welcome', local: false });
    const here = await openConnection(address + (await ticketOf(server)), server.url);
    expect(here.welcome).toMatchObject({ type: 'welcome', local: true });
  });
});

describe('calling over HTTP', () => {
  const post = (server: TestServer, headers: Record<string, string>, body = '{}') => fetch(`${server.url}/api/v1/listDevices`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

  it('needs the token, and an allowed origin when there is one', async () => {
    const server = await startTestServer();
    const authorization = `Bearer ${server.token}`;
    expect((await post(server, {})).status).toBe(401);
    expect((await post(server, { authorization: 'Bearer invented' })).status).toBe(401);
    expect((await post(server, { authorization })).status).toBe(200);
    expect((await post(server, { authorization, origin: server.url })).status).toBe(200);
    expect((await post(server, { authorization, origin: 'https://evil.example.com' })).status).toBe(403);
  });

  it('takes only JSON', async () => {
    const server = await startTestServer();
    const answer = await post(server, { authorization: `Bearer ${server.token}`, 'content-type': 'text/plain' });
    expect(answer.status).toBe(400);
    expect(await answer.json()).toMatchObject({ ok: false, error: { code: 'INVALID_PARAMS' } });
  });

  it('answers a preflight only to an allowed origin, and never with credentials', async () => {
    const server = await startTestServer();
    const ask = (origin: string) => fetch(`${server.url}/api/v1/listDevices`, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } });
    const right = await ask(server.url);
    expect(right.status).toBe(204);
    expect(right.headers.get('access-control-allow-origin')).toBe(server.url);
    expect(right.headers.get('access-control-allow-credentials')).toBeNull();
    const wrong = await ask('https://evil.example.com');
    expect(wrong.status).toBe(403);
    expect(wrong.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('refuses an unknown host also for a page', async () => {
    const server = await startTestServer();
    const { port } = new URL(server.url);
    const status = await new Promise((resolve) => request({ host: '127.0.0.1', port, path: '/docs', headers: { host: 'evil.example.com' } }, (response) => resolve(response.statusCode)).end());
    expect(status).toBe(421);
    expect((await fetch(`${server.url}/docs`)).status).toBe(200);
  });
});

describe('an address written in another way', () => {
  it('does not avoid the check of the origin', async () => {
    const server = await startTestServer();
    const { port } = new URL(server.url);
    const status = await new Promise((resolve) => {
      request({ host: '127.0.0.1', port, method: 'POST', path: '/%61pi/v1/getSnapshot', headers: { authorization: `Bearer ${server.token}`, origin: 'https://evil.example.com', 'content-type': 'application/json' } }, (response) => resolve(response.statusCode)).end('{}');
    });
    expect(status).toBe(403);
  });

  it('is answered and closed when it is not an address, so the server can still stop', async () => {
    const server = await startTestServer();
    const { host, port } = new URL(server.url);
    const socket = connect(Number(port), '127.0.0.1');
    const answer = await new Promise<string>((resolve) => {
      socket.once('data', (data) => resolve(String(data)));
      socket.write(`GET // HTTP/1.1\r\nHost: ${host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nOrigin: https://evil.example.com\r\n\r\n`);
    });
    expect(answer).toContain('400');
    await server.stop();
  });
});
