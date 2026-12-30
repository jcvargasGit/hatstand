import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSettings } from '../src/config';
import { makeHome, type TestHome } from './helpers/home';

let home: TestHome;
let user: string;
beforeEach(() => {
  home = makeHome();
  user = home.folder('user');
});
afterEach(() => home.remove());

const read = (env: NodeJS.ProcessEnv = {}) => readSettings(env, user);

describe('the settings of the server', () => {
  it('work with none written', () => {
    expect(read()).toEqual({ home: join(user, '.hatstand-server-dev'), host: '127.0.0.1', port: 4317, origins: [], safeMode: true, keyFile: null, realData: false, browser: 'automatic' });
  });

  it('are read from the environment', () => {
    const settings = read({ HATSTAND_HOME: '~/data', HATSTAND_PORT: '0', HATSTAND_ORIGINS: 'https://a.example.com, http://localhost:5173/', HATSTAND_SAFE_MODE: 'off', HATSTAND_KEY_FILE: '~/key' });
    expect(settings).toMatchObject({ home: join(user, 'data'), port: 0, origins: ['https://a.example.com', 'http://localhost:5173'], safeMode: false, keyFile: join(user, 'key') });
  });

  it.each([
    ['a port that is not a number', { HATSTAND_PORT: 'abc' }, /HATSTAND_PORT/],
    ['a port too high', { HATSTAND_PORT: '70000' }, /HATSTAND_PORT/],
    ['an address of another computer without https', { HATSTAND_ORIGINS: 'http://hatstand.example.com' }, /https/],
    ['an address with a path', { HATSTAND_ORIGINS: 'https://hatstand.example.com/app' }, /Write only/],
    ['something that is not an address', { HATSTAND_ORIGINS: 'example' }, /not an address/],
    ['every address with a star', { HATSTAND_ORIGINS: '*' }, /not an address/],
    ['a switch with another word', { HATSTAND_SAFE_MODE: 'no' }, /on or off/],
    ['listening to other computers with no https address', { HATSTAND_HOST: '0.0.0.0' }, /HATSTAND_ORIGINS/],
    ['listening to other computers with only local addresses', { HATSTAND_HOST: '0.0.0.0', HATSTAND_ORIGINS: 'http://localhost:5173' }, /HATSTAND_ORIGINS/],
    ['a folder that is not a full path', { HATSTAND_HOME: 'data' }, /full path/],
    ['a browser that is not there', { HATSTAND_BROWSER: '/no/such/browser' }, /HATSTAND_BROWSER/],
    ['a browser that is not a full path', { HATSTAND_BROWSER: 'chrome' }, /full path/],
    ['a key file inside the data', { HATSTAND_HOME: '~/data', HATSTAND_KEY_FILE: '~/data/key' }, /inside the data folder/],
  ])('stop the start with %s', (_name, env, reason) => {
    expect(() => read(env)).toThrow(reason);
  });

  it('let other computers in with an https address', () => {
    expect(read({ HATSTAND_HOST: '0.0.0.0', HATSTAND_ORIGINS: 'https://a.example.com' }).host).toBe('0.0.0.0');
  });
});

describe('the folders of the apps', () => {
  it.each(['.hatstand', '.hatstand-dev', '.hatstand/inside'])('are refused: ~/%s', (folder) => {
    expect(() => read({ HATSTAND_HOME: `~/${folder}` })).toThrow(/Choose another folder/);
  });

  it('are refused through a link, also for a folder that does not exist yet', () => {
    mkdirSync(join(user, '.hatstand'));
    symlinkSync(join(user, '.hatstand'), join(user, 'link'));
    expect(() => read({ HATSTAND_HOME: '~/link' })).toThrow(/Choose another folder/);
    expect(() => read({ HATSTAND_HOME: '~/link/new' })).toThrow(/Choose another folder/);
  });

  it.runIf(process.platform === 'darwin')('are refused when their letters are written in another case, which is the same folder on a Mac', () => {
    mkdirSync(join(user, '.hatstand'));
    expect(() => read({ HATSTAND_HOME: '~/.Hatstand' })).toThrow(/Choose another folder/);
  });

  it('take the real one when the person says so, and never the one of development', () => {
    expect(read({ HATSTAND_HOME: '~/.hatstand', HATSTAND_REAL_DATA: '1' }).realData).toBe(true);
    expect(() => read({ HATSTAND_HOME: '~/.hatstand-dev', HATSTAND_REAL_DATA: '1' })).toThrow(/hatstand-dev/);
  });
});
