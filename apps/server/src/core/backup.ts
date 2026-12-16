// A checked copy of a data folder, and the record that says it was made.
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, cpSync, createReadStream, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { takeFolder } from './folder-lock';
import { writePrivateFile } from './store';

const recordSchema = z.object({ id: z.string(), at: z.string(), from: z.string(), to: z.string(), files: z.number(), usedAt: z.string().optional() });
export type BackupRecord = z.infer<typeof recordSchema>;

const recordFile = (home: string) => join(home, 'server', 'backup.json');
/** What belongs to the program that runs, and means nothing in a copy. */
const NOT_COPIED = 'run';

/** A socket or a pipe has no content to copy. */
const isCopied = (path: string) => {
  const found = lstatSync(path);
  return found.isFile() || found.isDirectory() || found.isSymbolicLink();
};

/** Everything in a folder, as paths from it. A link counts as itself, and not as what it points to. */
function listed(root: string, folder = root): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if ((folder === root && entry.name === NOT_COPIED) || !isCopied(path)) return [];
    return entry.isDirectory() ? [relative(root, path), ...listed(root, path)] : [relative(root, path)];
  });
}

async function fingerprint(path: string): Promise<string> {
  const found = lstatSync(path);
  if (found.isSymbolicLink()) return `link ${readlinkSync(path)}`;
  if (found.isDirectory()) return `folder ${found.mode & 0o777}`;
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return `${found.mode & 0o777} ${hash.digest('hex')}`;
}

/** What is not the same in two folders. */
export async function differences(from: string, to: string): Promise<string[]> {
  const [before, after] = [new Set(listed(from)), new Set(listed(to))];
  const found = [...after].filter((path) => !before.has(path)).map((path) => `${path} is only in the copy`);
  for (const path of before) {
    if (!after.has(path)) found.push(`${path} is missing`);
    else if ((await fingerprint(join(from, path))) !== (await fingerprint(join(to, path)))) found.push(`${path} is different`);
  }
  return found;
}

/** Copies a data folder and compares every file. Nothing is written in the old folder until the copy is right, except the lock. */
export async function backUp(from: string, to: string, now = new Date()): Promise<BackupRecord> {
  if (!existsSync(join(from, 'companies'))) throw new Error(`${from} is not a data folder of Hatstand.`);
  if (existsSync(to)) throw new Error(`${to} already exists. Choose another place for the copy.`);
  mkdirSync(dirname(to), { recursive: true });
  const [source, parent] = [realpathSync.native(from), realpathSync.native(dirname(to))];
  if (`${parent}${sep}`.startsWith(`${source}${sep}`)) throw new Error('The copy cannot be inside the folder it copies.');

  const letGo = takeFolder(from);
  try {
    cpSync(source, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true, errorOnExist: true, filter: (path) => relative(source, path) !== NOT_COPIED && isCopied(path) });
    // The copy of a folder starts with the usual permissions, and these are private.
    for (const path of ['', ...listed(source)]) {
      const found = lstatSync(join(source, path));
      if (found.isDirectory()) chmodSync(join(to, path), found.mode & 0o777);
    }
    const wrong = await differences(source, to);
    if (wrong.length > 0) throw new Error(`The copy in ${to} is not equal, so it does not count:\n${wrong.slice(0, 20).join('\n')}`);
    const record: BackupRecord = { id: randomUUID(), at: now.toISOString(), from: source, to: realpathSync.native(to), files: listed(source).length };
    for (const home of [to, from]) writePrivateFile(recordFile(home), `${JSON.stringify(record, null, 2)}\n`);
    return record;
  } finally {
    letGo();
  }
}

function readRecord(home: string): BackupRecord | null {
  try {
    return recordSchema.parse(JSON.parse(readFileSync(recordFile(home), 'utf8')));
  } catch {
    return null;
  }
}

/** Refuses a folder with no checked copy. After the first use the copy can be moved or deleted. */
export function requireBackup(home: string, now = new Date()): void {
  const record = readRecord(home);
  const isCopyThere = record !== null && readRecord(record.to)?.id === record.id;
  if (!record || record.from !== realpathSync.native(home) || !(record.usedAt || isCopyThere)) {
    throw new Error(`There is no checked copy of ${home}. Close Hatstand and make one with: pnpm server:backup --from ${home}`);
  }
  if (!record.usedAt) writePrivateFile(recordFile(home), `${JSON.stringify({ ...record, usedAt: now.toISOString() }, null, 2)}\n`);
}
