import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceInfo, PairingInvite } from '@hatstand/contract/api';
import { DEVICE_REMOVED } from '@hatstand/contract/protocol';
import { Devices, UNUSED_DEVICE_MS } from '../src/security/devices';
import { PairingCodes, PAIRING_CODE_MS, Tickets } from '../src/security/one-use';
import { makeHome } from './helpers/home';
import { startTestServer, stopServers, type TestServer } from './helpers/server';

afterEach(stopServers);

const pairWith = (server: TestServer, code: string, headers: Record<string, string> = { origin: server.url }) =>
  fetch(`${server.url}/api/auth/pair`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ code, name: 'Laptop' }) });

describe('pairing a device', () => {
  it('gives a token of its own, and the server saves only its hash', async () => {
    const server = await startTestServer();
    const { token, deviceId } = await server.pair('Laptop');
    const answer = await server.call('listDevices', {}, token);
    expect(answer).toMatchObject({ ok: true, result: [{ id: deviceId, name: 'Laptop', current: true }] });
    expect(JSON.stringify(answer)).not.toContain('tokenHash');
    expect(readFileSync(join(server.home.paths.home, 'server', 'devices.json'), 'utf8')).not.toContain(token);
  });

  it('uses each code once, written by hand too', async () => {
    const server = await startTestServer();
    const code = new URL(server.pairingLink()).hash.slice(1);
    expect((await pairWith(server, ` ${code.toLowerCase().replace('-', ' ')} `)).status).toBe(200);
    expect((await pairWith(server, code)).status).toBe(401);
  });

  it('needs a page of Hatstand', async () => {
    const server = await startTestServer();
    const code = new URL(server.pairingLink()).hash.slice(1);
    expect((await pairWith(server, code, {})).status).toBe(403);
    expect((await pairWith(server, code, { origin: 'https://evil.example.com' })).status).toBe(403);
    expect((await pairWith(server, code)).status).toBe(200);
  });

  it('is blocked for a minute after five wrong codes, also for a right one', async () => {
    const server = await startTestServer();
    for (let attempt = 0; attempt < 5; attempt += 1) expect((await pairWith(server, 'WRONG-WRONG')).status).toBe(401);
    expect((await pairWith(server, new URL(server.pairingLink()).hash.slice(1))).status).toBe(429);
  });

  it('survives a restart of the server', async () => {
    const first = await startTestServer();
    const { token } = await first.pair();
    await first.stop();
    const second = await startTestServer({ home: first.home });
    expect((await second.call('listDevices', {}, token)).ok).toBe(true);
    expect((await second.call('listDevices', {}, first.token)).ok).toBe(false);
  });
});

describe('removing a device', () => {
  it('closes its connections at once, and only its own', async () => {
    const server = await startTestServer();
    const lost = await server.pair('Lost');
    const kept = await server.pair('Kept');
    const [lostConnection, keptConnection] = [await server.connect(lost.token), await server.connect(kept.token)];
    await server.ask('removeDevice', { deviceId: lost.deviceId });
    expect(await lostConnection.closed).toBe(DEVICE_REMOVED);
    expect((await server.call('listDevices', {}, lost.token)).ok).toBe(false);
    const answer = await keptConnection.call('listDevices');
    expect(answer.ok && (answer.result as DeviceInfo[]).map(({ name }) => name)).toEqual(['Kept']);
  });

  it('ignores what it still sends, and the codes it made', async () => {
    const server = await startTestServer();
    const lost = await server.pair('Lost');
    const connection = await server.connect(lost.token);
    const invited = await connection.call('createPairingCode');
    // A page that never answers the goodbye.
    connection.socket.pause();
    await server.ask('removeDevice', { deviceId: lost.deviceId });
    void connection.call('createCompany', { name: 'Acme', color: '#3b82f6' });
    const code = invited.ok ? (invited.result as PairingInvite).code : '';
    const response = await fetch(`${server.url}/api/auth/pair`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ code, name: 'Back again' }) });
    expect(code).not.toBe('');
    expect(response.status).toBe(401);
    connection.socket.resume();
    await connection.closed;
    expect((await server.ask<{ companies: unknown[] }>('getSnapshot')).companies).toEqual([]);
  });

  it('says when the device was already removed', async () => {
    const server = await startTestServer();
    expect(await server.call('removeDevice', { deviceId: crypto.randomUUID() })).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});

describe('what stops working with time', () => {
  it('a code after 5 minutes, and a block after one', () => {
    let now = 0;
    const codes = new PairingCodes(() => now);
    const { code } = codes.issue();
    now = PAIRING_CODE_MS + 1;
    expect(codes.use(code)).toBe('wrong');
    for (let attempt = 0; attempt < 4; attempt += 1) codes.use('WRONG');
    const fresh = codes.issue().code;
    expect(codes.use(fresh)).toBe('blocked');
    now += 60_001;
    expect(codes.use(fresh)).toEqual({ appWindow: false });
  });

  it('a ticket after 30 seconds', () => {
    let now = 0;
    const tickets = new Tickets(() => now);
    const [old, fresh] = [tickets.issue('a'), tickets.issue('b')];
    now = 29_999;
    expect(tickets.use(fresh)).toBe('b');
    now = 30_001;
    expect(tickets.use(old)).toBeNull();
  });

  it('nothing for a device saved before it could say which window it is', () => {
    const home = makeHome();
    const file = join(home.root, 'devices.json');
    const saved = { id: crypto.randomUUID(), name: 'Old', tokenHash: 'a'.repeat(64), createdAt: '2026-01-01T00:00:00.000Z', lastUsedAt: '2026-01-01T00:00:00.000Z' };
    writeFileSync(file, JSON.stringify({ devices: [saved] }));
    expect(new Devices(file).list()).toMatchObject([{ id: saved.id, name: 'Old' }]);
    home.remove();
  });

  it('a device not used in 30 days', () => {
    let now = Date.parse('2026-01-01');
    const home = makeHome();
    const devices = new Devices(join(home.root, 'devices.json'), () => now);
    const { token } = devices.add('Old');
    now += UNUSED_DEVICE_MS - 1000;
    expect(devices.find(token)).not.toBeNull();
    now += UNUSED_DEVICE_MS + 1000;
    expect(devices.find(token)).toBeNull();
    devices.removeUnused();
    expect(devices.list()).toEqual([]);
    home.remove();
  });
});
