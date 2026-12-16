// Brings the keys that the Electron app sealed to the running server. It never prints a value.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { methods } from '@hatstand/contract/methods/index';
import { answerSchema } from '@hatstand/contract/protocol';

type Server = { port: number; token: string };
type MoveOptions = {
  /** The data folder that the server uses. */
  home: string;
  decrypt(sealed: Buffer): string;
  say(line: string): void;
};

const SEALED_BY_ELECTRON = 'secrets.enc';
const KEPT = 'secrets.enc.electron-backup';

/** When a process started, as the server writes it in its lock. Another process can have the number of one that is gone. */
function processStart(pid: number): string | null {
  try {
    return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' }, stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
  } catch {
    return null;
  }
}

/** The server that has the folder now. A server that was killed leaves its files, and another program could have its port. */
function readServer(home: string): Server {
  const read = (name: string): unknown => JSON.parse(readFileSync(join(home, 'run', name), 'utf8'));
  try {
    const { port, token, pid } = read('server.json') as Partial<Server & { pid: number }>;
    const lock = read('server.lock') as { pid?: number; startedAt?: string };
    const isRunning = typeof pid === 'number' && lock.pid === pid && processStart(pid) === lock.startedAt;
    if (isRunning && typeof port === 'number' && typeof token === 'string') return { port, token };
  } catch {
    // The reason is the same for a missing file and a broken one.
  }
  throw new Error(`No server is running on ${home}. Start it first with: pnpm server:start`);
}

async function call({ port, token }: Server, method: string, args: Record<string, unknown>): Promise<void> {
  const response = await fetch(`http://127.0.0.1:${port}/api/v1/${method}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const answer = answerSchema.parse(await response.json());
  if (!answer.ok) throw new Error(answer.error.message);
}

function readKeys(file: string, decrypt: MoveOptions['decrypt']): [string, string][] {
  const keys: unknown = JSON.parse(decrypt(readFileSync(file)));
  const entries = keys && typeof keys === 'object' ? Object.entries(keys) : [];
  return entries.filter((entry): entry is [string, string] => typeof entry[1] === 'string');
}

/** Why the server would refuse this key, found before any of them is sent. */
function assertAccepted(args: Record<string, unknown>): void {
  for (const { name, schema } of methods.setSecret.args) {
    if (!schema.safeParse(args[name]).success) throw new Error(`The server does not accept the key ${String(args.name)}. Nothing was moved.`);
  }
}

/**
 * Moves the keys of every client, and says how many clients failed. The server keeps a client closed while the old file has
 * its name, so a move that was cut can run again and nobody sees only part of the keys.
 */
export async function moveKeys({ home, decrypt, say }: MoveOptions): Promise<number> {
  const server = readServer(home);
  const companies = join(home, 'companies');
  const waiting = existsSync(companies) ? readdirSync(companies).filter((id) => existsSync(join(companies, id, SEALED_BY_ELECTRON))) : [];
  if (waiting.length === 0) say('No client has keys of the Electron app.');

  let failed = 0;
  for (const companyId of waiting) {
    const inClient = (name: string) => join(companies, companyId, name);
    try {
      const keys = readKeys(inClient(SEALED_BY_ELECTRON), decrypt).map(([name, value]) => ({ companyId, name, value }));
      keys.forEach(assertAccepted);
      for (const key of keys) await call(server, 'setSecret', key);
      renameSync(inClient(SEALED_BY_ELECTRON), inClient(KEPT));
      say(`${companyId}: ${keys.length} moved`);
    } catch (error) {
      failed += 1;
      say(`${companyId}: not moved. ${error instanceof Error ? error.message : 'Unknown reason.'}`);
    }
  }
  if (failed < waiting.length) {
    await call(server, 'refreshProtection', {});
    say('Reload the pages of Hatstand that are open.');
  }
  return failed;
}
