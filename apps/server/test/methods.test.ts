import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { METHOD_NAMES, methods } from '@hatstand/contract/methods/index';
import { createHatstand } from '../src/container';
import { serverPorts } from '../src/platform/ports';
import { makeHome } from './helpers/home';
import { filesWithContent } from './helpers/files';
import { startTestServer, stopServers, type TestServer } from './helpers/server';

let server: TestServer;
beforeAll(async () => {
  server = await startTestServer();
});
afterAll(stopServers);

const codeOf = async (method: string, args: unknown) => {
  const answer = await server.call(method, args);
  return answer.ok ? 'ok' : answer.error.code;
};

const WRONG_VALUES = [7, {}, [], 'a\u0000b', true];

describe('every method', () => {
  it('is reachable over the network', async () => {
    const codes = await Promise.all(METHOD_NAMES.filter((name) => methods[name].args.length > 0).map(async (name) => [name, await codeOf(name, { invented: 1 })]));
    expect(codes.filter(([, code]) => code === 'UNKNOWN_METHOD')).toEqual([]);
    expect(await codeOf('inventedMethod', {})).toBe('UNKNOWN_METHOD');
    expect(await codeOf('constructor', {})).toBe('UNKNOWN_METHOD');
  });

  it('refuses a missing, a wrong and an unknown argument, and changes no file', async () => {
    const before = filesWithContent(server.home.paths.companiesDir);
    for (const name of METHOD_NAMES) {
      expect(await codeOf(name, { invented: 1 }), `${name} with an unknown argument`).toBe('INVALID_PARAMS');
      const required = methods[name].args.filter(({ schema }) => !schema.safeParse(undefined).success);
      if (required.length > 0) expect(await codeOf(name, {}), `${name} with no arguments`).toBe('INVALID_PARAMS');
      for (const { name: argument, schema } of methods[name].args) {
        const wrong = WRONG_VALUES.find((value) => !schema.safeParse(value).success);
        expect(wrong, `${name} accepts anything as ${argument}`).toBeDefined();
        const answer = await server.call(name, { [argument]: wrong });
        expect(!answer.ok && answer.error.issues?.some(({ path }) => path.split('.')[0] === argument), `${name} with a wrong ${argument}`).toBe(true);
      }
    }
    expect(filesWithContent(server.home.paths.companiesDir)).toEqual(before);
  });

  it('is answered by something: none is waiting for its phase', async () => {
    const home = makeHome();
    const unused = () => Promise.reject(new Error('Nothing calls this here.'));
    const hatstand = await createHatstand({
      home: home.paths.home,
      userHome: home.folder('user'),
      keys: { vault: { isOpen: () => true, prepare: unused, read: () => ({}), write: () => {} }, protection: { status: unused, unlock: unused, choose: unused }, onOpen: () => {} },
      emit: () => {},
      notify: () => {},
      ...serverPorts({ path: '', nodePath: '' }),
    });
    hatstand.stopBackground();
    expect(Object.keys(hatstand.api).sort()).toEqual([...METHOD_NAMES].sort());
    home.remove();
  });

  it.each(['pickDirectory', 'pickFile'])('%s says that the page has to ask', async (name) => {
    expect(await codeOf(name, { title: 'Choose' })).toBe('NEEDS_INTERFACE');
  });

  it('is in the page that describes them', async () => {
    const page = await (await fetch(`${server.url}/docs`)).text();
    expect(METHOD_NAMES.filter((name) => !page.includes(`<h2>${name}</h2>`))).toEqual([]);
  });
});

describe('the log', () => {
  it('has the method, the result and the time, and never an argument', async () => {
    await server.call('removeDevice', { deviceId: 'a-secret-argument' });
    const line = server.logs.find((item) => item.includes('removeDevice INVALID_PARAMS'));
    expect(line).toMatch(/removeDevice INVALID_PARAMS \d+ms$/);
    expect(server.logs.join('\n')).not.toContain('a-secret-argument');
  });
});
