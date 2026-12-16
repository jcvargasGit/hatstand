// Brings the keys that the Electron app sealed to the running server. It never prints a value.
import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { answerSchema } from '@hatstand/contract/protocol';

type Server = { port: number; token: string };
type MoveOptions = {
  /** The data folder that the server uses. */
  home: string;
  decrypt(sealed: Buffer): string;
  say(line: string): void;
};

const SEALED_BY_ELECTRON = 'secrets.enc';
/** The name while its keys are on their way, so a move that was cut can go on. */
const MOVING = 'secrets.enc.moving';
const KEPT = 'secrets.enc.electron-backup';

function readServer(home: string): Server {
  try {
    const { port, token } = JSON.parse(readFileSync(join(home, 'run', 'server.json'), 'utf8')) as Partial<Server>;
    if (typeof port === 'number' && typeof token === 'string') return { port, token };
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

/** Moves the keys of every client, and says how many clients failed. */
export async function moveKeys({ home, decrypt, say }: MoveOptions): Promise<number> {
  const server = readServer(home);
  const companies = join(home, 'companies');
  const waiting = existsSync(companies) ? readdirSync(companies).filter((id) => [SEALED_BY_ELECTRON, MOVING].some((name) => existsSync(join(companies, id, name)))) : [];
  if (waiting.length === 0) say('No client has keys of the Electron app.');

  let failed = 0;
  for (const companyId of waiting) {
    const inClient = (name: string) => join(companies, companyId, name);
    const [from, moving] = [inClient(SEALED_BY_ELECTRON), inClient(MOVING)];
    let isMoving = existsSync(moving);
    try {
      const keys = readKeys(isMoving ? moving : from, decrypt);
      // The server refuses to write keys next to the ones of Electron, so nobody loses them by mistake.
      if (!isMoving) renameSync(from, moving);
      isMoving = true;
      for (const [name, value] of keys) await call(server, 'setSecret', { companyId, name, value });
      renameSync(moving, inClient(KEPT));
      say(`${companyId}: ${keys.length} moved`);
    } catch (error) {
      failed += 1;
      if (isMoving) renameSync(moving, from);
      say(`${companyId}: not moved. ${error instanceof Error ? error.message : 'Unknown reason.'}`);
    }
  }
  return failed;
}
