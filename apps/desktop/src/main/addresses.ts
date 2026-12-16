// Which addresses a window may open. Pure, so a test covers them without Electron.
import { DEFAULT_SERVER_URL } from '@hatstand/contract/shell';

const LOCAL_NAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

const parse = (address: string): URL | null => (URL.canParse(address) ? new URL(address) : null);

/** The origin of the server. The token of this device goes there, so another computer needs HTTPS. */
export function serverOrigin(env: NodeJS.ProcessEnv): string {
  const address = env.HATSTAND_SERVER_URL || DEFAULT_SERVER_URL;
  const url = parse(address);
  const isSafe = url?.protocol === 'https:' || (url?.protocol === 'http:' && LOCAL_NAMES.has(url.hostname));
  if (!url || !isSafe) throw new Error(`HATSTAND_SERVER_URL is "${address}". Write the address of the server, such as ${DEFAULT_SERVER_URL}, or one that starts with https://.`);
  return url.origin;
}

export const isOfServer = (address: string, origin: string): boolean => parse(address)?.origin === origin;

/** What to do with a new window: the form of a task is the only one that opens here. */
export function newWindowTarget(address: string, origin: string): 'draft' | 'browser' | 'refused' {
  const url = parse(address);
  if (!url) return 'refused';
  if (url.origin === origin) return /^\/new\/[A-Za-z0-9-]+$/.test(url.pathname) ? 'draft' : 'refused';
  return url.protocol === 'https:' || url.protocol === 'http:' ? 'browser' : 'refused';
}
