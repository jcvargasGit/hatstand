import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { KeyInfo } from '@hatstand/contract/schemas';
import { moveKeys } from '../../apps/desktop/src/export-keys/move-keys';
import { memoryKeychain, startTestServer, stopServers } from '../../apps/server/test/helpers/server';

afterEach(stopServers);

// A stand-in for the safe storage of Electron.
const seal = (keys: Record<string, string>) => Buffer.from(JSON.stringify(keys)).map((byte) => byte ^ 0x5a);
const decrypt = (sealed: Buffer) => Buffer.from(sealed.map((byte) => byte ^ 0x5a)).toString('utf8');

async function setup() {
  const server = await startTestServer({ keychain: memoryKeychain().keychain });
  await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
  await server.ask('createCompany', { name: 'Globex', color: '#e8a33d' });
  const inClient = (companyId: string, name: string) => join(server.home.paths.companiesDir, companyId, name);
  writeFileSync(inClient('acme', 'secrets.enc'), seal({ API_KEY: 'made-up-value', GITHUB_TOKEN: 'made-up-token' }));
  writeFileSync(inClient('acme', 'keys.yaml'), 'keys:\n  API_KEY:\n    savedAt: "2026-01-01T00:00:00.000Z"\n    note: The one of the team\n');
  const lines: string[] = [];
  const move = (open = decrypt) => moveKeys({ home: server.home.paths.home, decrypt: open, say: (line) => lines.push(line) });
  return { server, inClient, move, lines };
}

it('brings the keys to the server, keeps the old file and the notes, and shows no value', async () => {
  const { server, inClient, move, lines } = await setup();
  expect(await server.call('setSecret', { companyId: 'acme', name: 'OTHER', value: 'x' })).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
  expect(await move()).toBe(0);
  expect((await server.ask<KeyInfo[]>('listKeys', { companyId: 'acme' })).map(({ name, note }) => ({ name, note }))).toEqual([{ name: 'API_KEY', note: 'The one of the team' }, { name: 'GITHUB_TOKEN', note: undefined }]);
  expect(existsSync(inClient('acme', 'secrets.enc'))).toBe(false);
  expect(decrypt(readFileSync(inClient('acme', 'secrets.enc.electron-backup')))).toContain('made-up-value');
  expect(readFileSync(inClient('acme', 'secrets.v2.enc')).includes('made-up-value')).toBe(false);
  expect([...lines, ...server.logs].join('\n')).not.toContain('made-up');
  expect(await server.call('setSecret', { companyId: 'acme', name: 'OTHER', value: 'x' })).toMatchObject({ ok: true });
  expect(await move()).toBe(0);
  expect(lines.at(-1)).toBe('No client has keys of the Electron app.');
});

it('leaves everything as it was when the keys do not open, and says why', async () => {
  const { inClient, move, lines } = await setup();
  const before = readFileSync(inClient('acme', 'secrets.enc'));
  const failed = await move(() => {
    throw new Error('The keychain said no.');
  });
  expect(failed).toBe(1);
  expect(lines).toEqual(['acme: not moved. The keychain said no.']);
  expect(readFileSync(inClient('acme', 'secrets.enc'))).toEqual(before);
});

it('needs the server to be running', async () => {
  const { server, move } = await setup();
  await server.stop();
  await expect(move()).rejects.toThrow('No server is running');
});
