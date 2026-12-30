// The settings of the server, from the environment. A wrong one stops the start, with the reason.
import { existsSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { expandUserPath } from './core/paths';

/** Where "pnpm hatstand" opens the page: a window of its own if there is a browser for it, a tab of the default browser, or a window of the browser at this path. */
export type BrowserChoice = 'automatic' | 'default' | (string & {});

export type Settings = {
  home: string;
  host: string;
  port: number;
  /** The addresses a person added, besides the ones of this computer. */
  origins: string[];
  safeMode: boolean;
  keyFile: string | null;
  /** The folder is the one of the app the person works in, which needs a checked copy first. */
  realData: boolean;
  browser: BrowserChoice;
};

export const DEFAULT_HOME = '.hatstand-server-dev';
export const DEFAULT_PORT = 4317;
/** Where the sandbox keeps its made-up world. */
export const SANDBOX_FOLDER = join(tmpdir(), 'hatstand-server-sandbox');
export const sandboxHome = (root = SANDBOX_FOLDER) => join(root, 'data');
const LOCAL_HOSTS = ['127.0.0.1', 'localhost'];

export const isLocalOrigin = (origin: string): boolean => {
  try {
    return LOCAL_HOSTS.includes(new URL(origin).hostname);
  } catch {
    return false;
  }
};

/** The same path with its links followed, and the letters as the disk has them, because on a Mac ~/.Hatstand is ~/.hatstand. A folder that does not exist yet follows the links of the one that will hold it. */
export function followLinks(path: string): string {
  if (existsSync(path)) return realpathSync.native(path);
  const parent = dirname(path);
  return parent === path ? path : join(followLinks(parent), basename(path));
}

const isInside = (path: string, folder: string) => {
  const from = relative(folder, path);
  return from === '' || (!from.startsWith('..') && !isAbsolute(from));
};

function readPath(name: string, value: string, userHome: string): string {
  const path = expandUserPath(value, userHome);
  if (!isAbsolute(path)) throw new Error(`${name} must be a full path, starting with / or ~/.`);
  return resolve(path);
}

function readHome(env: NodeJS.ProcessEnv, userHome: string, realData: boolean): string {
  const home = readPath('HATSTAND_HOME', env.HATSTAND_HOME ?? `~/${DEFAULT_HOME}`, userHome);
  const real = followLinks(home);
  const isIn = (name: string) => {
    const folder = followLinks(join(userHome, name));
    return isInside(real, folder);
  };
  if (isIn('.hatstand-dev')) throw new Error('HATSTAND_HOME is ~/.hatstand-dev, the folder of "pnpm dev". Choose another folder.');
  if (isIn('.hatstand') && !realData) {
    throw new Error('HATSTAND_HOME is ~/.hatstand, the folder of the app you work in. Choose another folder, or read "The real data" in specs/001-monorepo-and-server.md.');
  }
  return home;
}

function readPort(value: string | undefined): number {
  if (value === undefined || value === '') return DEFAULT_PORT;
  const port = Number(value);
  if (!/^\d+$/.test(value) || port > 65_535) throw new Error(`HATSTAND_PORT is "${value}". Write a number from 0 to 65535.`);
  return port;
}

function readOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`HATSTAND_ORIGINS has "${value}", which is not an address. Write it whole, such as https://hatstand.example.com.`);
  }
  if (url.origin !== value.replace(/\/$/, '').toLowerCase()) throw new Error(`HATSTAND_ORIGINS has "${value}". Write only the protocol, the name and the port, such as ${url.origin}.`);
  const isWeb = url.protocol === 'https:' || (url.protocol === 'http:' && isLocalOrigin(url.origin));
  if (!isWeb) throw new Error(`HATSTAND_ORIGINS has "${value}". An address of another computer must start with https://.`);
  return url.origin;
}

function readSwitch(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  if (value !== 'on' && value !== 'off') throw new Error(`${name} is "${value}". Write on or off.`);
  return value === 'on';
}

function readBrowser(value: string | undefined, userHome: string): BrowserChoice {
  if (!value) return 'automatic';
  if (value === 'default') return value;
  const path = readPath('HATSTAND_BROWSER', value, userHome);
  if (!existsSync(path)) throw new Error(`HATSTAND_BROWSER is ${path}, which does not exist. Write the full path of a browser, or default.`);
  return path;
}

const isRealFolder = (home: string, userHome: string) => isInside(followLinks(home), followLinks(join(userHome, '.hatstand')));

export function readSettings(env: NodeJS.ProcessEnv, userHome: string): Settings {
  const home = readHome(env, userHome, env.HATSTAND_REAL_DATA === '1');
  const realData = isRealFolder(home, userHome);
  const host = env.HATSTAND_HOST || '127.0.0.1';
  const origins = (env.HATSTAND_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean).map(readOrigin);
  if (!LOCAL_HOSTS.includes(host) && !origins.some((origin) => !isLocalOrigin(origin))) {
    throw new Error(`HATSTAND_HOST is ${host}, so other computers could reach Hatstand. Add the https:// address they will use to HATSTAND_ORIGINS.`);
  }
  const keyFile = env.HATSTAND_KEY_FILE ? readPath('HATSTAND_KEY_FILE', env.HATSTAND_KEY_FILE, userHome) : null;
  if (keyFile && isInside(followLinks(keyFile), followLinks(home))) throw new Error('HATSTAND_KEY_FILE is inside the data folder. Keep it in another place, so a copy of the data does not open the keys.');
  return { home, host, port: readPort(env.HATSTAND_PORT), origins, safeMode: readSwitch('HATSTAND_SAFE_MODE', env.HATSTAND_SAFE_MODE, true), keyFile, realData, browser: readBrowser(env.HATSTAND_BROWSER, userHome) };
}
