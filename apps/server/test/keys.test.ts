import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import type { KeyInfo } from '@hatstand/contract/schemas';
import { filesWithContent } from './helpers/files';
import { memoryKeychain, startTestServer, stopServers } from './helpers/server';
import { reply } from './helpers/services';

afterEach(stopServers);

const ofAcme = { companyId: 'acme' };
const createAcme = (server: Awaited<ReturnType<typeof startTestServer>>) => server.ask('createCompany', { name: 'Acme', color: '#3b82f6' });

describe('the keys of a client, using only the network', () => {
  it('are never in an answer, an event, a log or a file', async () => {
    const value = `ghp_${randomUUID()}`;
    const { keychain } = memoryKeychain();
    const server = await startTestServer({ keychain, ports: { fetch: async () => reply(200) } });
    const connection = await server.connect();
    await createAcme(server);

    const answers = [
      await connection.call('setSecret', { ...ofAcme, name: 'GITHUB_TOKEN', value }),
      await connection.call('importEnvFile', { ...ofAcme, text: `API_SECRET=${value}\nREGION=eu` }),
      await connection.call('checkKey', { ...ofAcme, name: 'GITHUB_TOKEN' }),
      await connection.call('setKeyNote', { ...ofAcme, name: 'GITHUB_TOKEN', note: 'For the invoices' }),
      await connection.call('listKeys', ofAcme),
      await connection.call('listSecretNames', ofAcme),
      await connection.call('keyProtection'),
      await connection.call('getSnapshot'),
    ];
    expect(answers.map((answer) => answer.ok)).toEqual(answers.map(() => true));
    expect(answers[4]).toMatchObject({ result: [{ name: 'API_SECRET' }, { name: 'GITHUB_TOKEN', note: 'For the invoices', check: { result: 'valid' } }, { name: 'REGION' }] });
    expect(JSON.stringify(answers)).not.toContain(value);
    expect(JSON.stringify(connection.events)).not.toContain(value);
    expect(server.logs.join('\n')).not.toContain(value);
    expect(Object.values(filesWithContent(server.home.paths.home)).join('\n')).not.toContain(value);
  });

  it('can be deleted, and a wrong name is refused before anything is saved', async () => {
    const server = await startTestServer(memoryKeychain());
    await createAcme(server);
    await server.ask('setSecret', { ...ofAcme, name: 'API_KEY', value: 'one' });
    expect(await server.call('setSecret', { ...ofAcme, name: 'not a name', value: 'two' })).toMatchObject({ error: { code: 'INVALID_PARAMS' } });
    expect((await server.ask<KeyInfo[]>('listKeys', ofAcme)).map(({ name }) => name)).toEqual(['API_KEY']);
    await server.ask('deleteSecret', { ...ofAcme, name: 'API_KEY' });
    expect(await server.ask('listKeys', ofAcme)).toEqual([]);
  });

  it('says which key the provider rejected', async () => {
    const server = await startTestServer({ ...memoryKeychain(), ports: { fetch: async () => reply(401) } });
    await createAcme(server);
    await server.ask('setSecret', { ...ofAcme, name: 'GITHUB_TOKEN', value: 'old' });
    await server.ask('checkKey', { ...ofAcme, name: 'GITHUB_TOKEN' });
    expect(await server.ask('listKeys', ofAcme)).toMatchObject([{ check: { result: 'rejected' } }]);
  });
});
