import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KeyProtectionStatus } from '@hatstand/contract/api';
import type { Company } from '@hatstand/contract/schemas';
import { Keyring, readKeyFile } from '../src/security/keyring';
import { makeCommittedRepo, makeHome, type TestHome } from './helpers/home';
import { memoryKeychain, noKeychain, startTestServer, stopServers, type TestServer } from './helpers/server';
import { reply } from './helpers/services';

afterEach(stopServers);

const PASSPHRASE = 'correct horse battery';
const VALUE = 'ghp_a_made_up_key_0123456789';
const ofAcme = { companyId: 'acme' };
const saveKey = (server: TestServer, value = VALUE) => server.call('setSecret', { ...ofAcme, name: 'GITHUB_TOKEN', value });
const status = (server: TestServer) => server.ask<KeyProtectionStatus>('keyProtection');

/** Asking GitHub with the saved key is how a test sees that the key could be read. */
function spyingFetch() {
  const seen: (string | null)[] = [];
  const fetch: typeof globalThis.fetch = async (_url, init) => {
    seen.push(new Headers(init?.headers).get('authorization'));
    return reply(200);
  };
  return { seen, fetch };
}

const keyFileIn = (home: TestHome) => {
  const file = join(home.root, 'key');
  writeFileSync(file, 'x'.repeat(44), { mode: 0o600 });
  return file;
};

const PROTECTIONS: [string, (home: TestHome) => Parameters<typeof startTestServer>[0]][] = [
  ['keychain', () => memoryKeychain()],
  ['passphrase', () => ({})],
  ['key-file', (home) => ({ settings: { keyFile: keyFileIn(home) } })],
];

describe('the protection of the keys', () => {
  it.each(PROTECTIONS)('%s: saves, starts again, opens and reads', async (protection, optionsFor) => {
    const home = makeHome();
    const options = optionsFor(home);
    const first = await startTestServer({ ...options, home });
    await first.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    expect(await status(first)).toMatchObject({ protection: null, open: false });
    if (protection === 'passphrase') {
      expect(await saveKey(first)).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
      await first.ask('chooseKeyProtection', { protection, passphrase: PASSPHRASE });
    }
    expect(await saveKey(first)).toMatchObject({ ok: true });
    expect(await status(first)).toMatchObject({ protection, open: true });
    await first.stop();

    const { seen, fetch } = spyingFetch();
    const second = await startTestServer({ ...options, home, ports: { fetch } });
    if (protection === 'passphrase') {
      expect(await status(second)).toMatchObject({ protection, open: false, reason: expect.stringContaining('passphrase') });
      expect(await second.call('checkKey', { ...ofAcme, name: 'GITHUB_TOKEN' })).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
      await second.ask('unlockKeys', { passphrase: PASSPHRASE });
    }
    await second.ask('checkKey', { ...ofAcme, name: 'GITHUB_TOKEN' });
    expect(seen).toEqual([`Bearer ${VALUE}`]);
    expect(readFileSync(join(home.paths.home, 'server', 'key.json'), 'utf8')).not.toContain(PASSPHRASE);
  });

  it('changes without touching the keys', async () => {
    const memory = memoryKeychain();
    const server = await startTestServer(memory);
    await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    await saveKey(server);
    const before = readFileSync(server.home.paths.sealedKeysFile('acme'));
    await server.ask('chooseKeyProtection', { protection: 'passphrase', passphrase: PASSPHRASE });
    expect(readFileSync(server.home.paths.sealedKeysFile('acme'))).toEqual(before);
    expect([...memory.saved]).toEqual([]);
    await server.stop();

    const again = await startTestServer({ home: server.home, ...memory });
    expect(await status(again)).toMatchObject({ protection: 'passphrase', open: false });
  });

  it.each([
    ['a short passphrase', { protection: 'passphrase', passphrase: 'short' }, '12 characters'],
    ['a keychain that does not work', { protection: 'keychain' }, 'no keychain'],
    ['a key file nobody named', { protection: 'key-file' }, 'HATSTAND_KEY_FILE'],
  ])('refuses %s', async (_name, args, reason) => {
    const server = await startTestServer();
    expect(await server.call('chooseKeyProtection', args)).toMatchObject({ error: { code: 'REFUSED', message: expect.stringContaining(reason) } });
    expect(await status(server)).toMatchObject({ protection: null });
  });

  it('stays closed when the keychain no longer has the key, and never makes a new one', async () => {
    const memory = memoryKeychain();
    const first = await startTestServer(memory);
    await first.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    await saveKey(first);
    await first.stop();
    memory.saved.clear();

    const second = await startTestServer({ home: first.home, ...memory });
    expect(await status(second)).toMatchObject({ protection: 'keychain', open: false, reason: expect.stringContaining('keychain') });
    expect(await saveKey(second, 'another')).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
    expect(await second.call('chooseKeyProtection', { protection: 'passphrase', passphrase: PASSPHRASE })).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
    await second.stop();

    rmSync(join(first.home.paths.home, 'server', 'key.json'));
    const third = await startTestServer({ home: first.home, ...memory });
    expect(await saveKey(third, 'another')).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
    expect(existsSync(join(first.home.paths.home, 'server', 'key.json'))).toBe(false);
  });

  it('does not open the keys of one client as those of another, and leaves a damaged file as it is', async () => {
    const server = await startTestServer(memoryKeychain());
    const { paths } = server.home;
    for (const name of ['Acme', 'Globex']) await server.ask('createCompany', { name, color: '#3b82f6' });
    await saveKey(server);
    copyFileSync(paths.sealedKeysFile('acme'), paths.sealedKeysFile('globex'));
    expect(await server.call('listKeys', { companyId: 'globex' })).toMatchObject({ error: { code: 'REFUSED', message: expect.stringContaining('damaged') } });

    writeFileSync(paths.sealedKeysFile('globex'), 'nonsense');
    expect(await server.call('setSecret', { companyId: 'globex', name: 'A', value: 'b' })).toMatchObject({ ok: false });
    expect(readFileSync(paths.sealedKeysFile('globex'), 'utf8')).toBe('nonsense');
  });

  it('counts a client with only the file of the desktop app as closed, and never changes that file', async () => {
    const server = await startTestServer(memoryKeychain());
    const { paths } = server.home;
    await server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });
    writeFileSync(paths.secretsFile('acme'), 'sealed by the desktop app');
    const { token } = await server.pair();
    const answer = await server.call('setSecret', { companyId: 'acme', name: 'GITHUB_TOKEN', value: 'made-up' }, token);
    expect(answer).toMatchObject({ error: { code: 'KEYS_LOCKED', message: expect.stringContaining('desktop app') } });
    expect(readFileSync(paths.secretsFile('acme'), 'utf8')).toBe('sealed by the desktop app');
  });
});

describe('while the keys are closed', () => {
  /** A client with a key and a checked repository, in a server that started again and has no passphrase yet. */
  async function closedServer() {
    const free = { settings: { safeMode: false } };
    const first = await startTestServer(free);
    const repo = makeCommittedRepo(first.home.folder('code', 'api'));
    const company = await first.ask<Company>('createCompany', { name: 'Acme', color: '#3b82f6' });
    await first.ask('saveCompany', { company: { ...company, projects: [{ id: 'api', name: 'api', path: repo }] } });
    await first.ask('createCompany', { name: 'Globex', color: '#3b82f6' });
    await first.ask('chooseKeyProtection', { protection: 'passphrase', passphrase: PASSPHRASE });
    await saveKey(first);
    await first.ask('setKeyNote', { ...ofAcme, name: 'GITHUB_TOKEN', note: 'For the invoices' });
    await first.ask('installGuard', ofAcme);
    await first.stop();
    return { server: await startTestServer({ ...free, home: first.home }), repo };
  }

  const commit = (repo: string, content: string) => {
    writeFileSync(join(repo, 'settings.txt'), content);
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'settings'], { cwd: repo, stdio: 'pipe' });
  };

  it('the commit check still blocks a key, also after it is told to refresh', async () => {
    const { server, repo } = await closedServer();
    await server.ask('refreshProtection');
    expect(() => commit(repo, `token = ${VALUE}`)).toThrow(/secret GITHUB_TOKEN/);
    expect(await server.call('installGuard', ofAcme)).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
    expect(() => commit(repo, `token = ${VALUE}`)).toThrow(/secret GITHUB_TOKEN/);
  });

  it('names, dates and notes can be read, and a client with no keys works', async () => {
    const { server } = await closedServer();
    expect(await server.ask('listKeys', ofAcme)).toMatchObject([{ name: 'GITHUB_TOKEN', note: 'For the invoices', savedAt: expect.any(String) }]);
    expect(await server.ask('listSecretNames', ofAcme)).toEqual(['GITHUB_TOKEN']);
    expect(await server.ask('listKeys', { companyId: 'globex' })).toEqual([]);
    expect(await server.ask('syncTrackers', { companyId: 'globex' })).toBeDefined();
    expect(await server.call('syncTrackers', ofAcme)).toMatchObject({ error: { code: 'KEYS_LOCKED' } });
  });

  it('opening them tells every page', async () => {
    const { server } = await closedServer();
    const connection = await server.connect();
    await server.ask('unlockKeys', { passphrase: PASSPHRASE });
    await vi.waitFor(() => expect(connection.eventsOf('state-changed').length).toBeGreaterThan(0));
  });
});

describe('a wrong passphrase', () => {
  it('makes the person wait after five, longer each time, up to 5 minutes', async () => {
    const home = makeHome();
    let now = 0;
    const options = { file: join(home.root, 'key.json'), keychain: noKeychain, keychainTrial: noKeychain, keyFile: null, hasSealedKeys: () => false, now: () => now };
    await new Keyring(options).choose('passphrase', PASSPHRASE);
    const keyring = new Keyring(options);
    await keyring.start();

    const waits: number[] = [];
    for (let tries = 0; tries < 12; tries += 1) {
      await expect(keyring.unlock('a wrong passphrase')).rejects.toThrow('not the passphrase');
      const answer: unknown = await keyring.unlock(PASSPHRASE.toUpperCase()).catch((error: Error) => error.message);
      const seconds = Number(/in (\d+) seconds/.exec(String(answer))?.[1] ?? 0);
      if (seconds > 0) waits.push(seconds);
      now += seconds * 1000;
    }
    expect(waits.slice(0, 7)).toEqual([10, 20, 40, 80, 160, 300, 300]);
    await keyring.unlock(PASSPHRASE);
    expect(keyring.isOpen()).toBe(true);
    home.remove();
  }, 60_000);
});

describe('the key file', () => {
  it.each([
    ['is not there', (_file: string) => {}, 'there is no file'],
    ['others can read', (file: string) => { writeFileSync(file, 'x'.repeat(44)); chmodSync(file, 0o644); }, 'Other users'],
    ['is too short', (file: string) => writeFileSync(file, 'short', { mode: 0o600 }), 'too short'],
  ])('stops the start when it %s', async (_name, prepare, reason) => {
    const home = makeHome();
    const file = join(home.root, 'secret', 'key');
    mkdirSync(dirname(file));
    prepare(file);
    expect(() => readKeyFile(file)).toThrow(reason);
    await expect(startTestServer({ home, settings: { keyFile: file } })).rejects.toThrow(reason);
  });
});
