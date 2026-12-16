// One program at a time on a data folder. Hatstand marks every session as stopped when it starts, so a second one would break the first.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { withFileLock } from './store';

const holderSchema = z.object({ pid: z.number().int().positive(), startedAt: z.string() });
type Holder = z.infer<typeof holderSchema>;

export const folderLockFile = (home: string) => join(home, 'run', 'server.lock');

/**
 * When a process started, or null when there is none. The system gives an old number to a new process, so the number alone is not enough.
 * Always in the same time zone, so a computer that travels still knows its own lock.
 */
function processStart(pid: number): string | null {
  try {
    const started = execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' }, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return started || null;
  } catch {
    return null;
  }
}

function readHolder(file: string): Holder | null {
  try {
    const holder = holderSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    return holder.success ? holder.data : null;
  } catch {
    return null;
  }
}

/** The process that uses a data folder, or null when nobody does. */
export function folderHolder(home: string): number | null {
  const holder = readHolder(folderLockFile(home));
  return holder && processStart(holder.pid) === holder.startedAt ? holder.pid : null;
}

/** Takes a data folder for this process, or fails with who has it. Gives back the function that lets it go. */
export function takeFolder(home: string): () => void {
  const file = folderLockFile(home);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const startedAt = processStart(process.pid);
  if (!startedAt) throw new Error('Hatstand needs the command "ps" to know if another program uses its data. Install it first. On Debian and Ubuntu it is in the package procps.');
  const me: Holder = { pid: process.pid, startedAt };
  withFileLock(`${file}.taking`, () => {
    const holder = folderHolder(home);
    if (holder !== null) throw new Error(`Hatstand is already running on ${home} (process ${holder}). Close it first, or choose another folder with HATSTAND_HOME.`);
    writeFileSync(file, JSON.stringify(me), { mode: 0o600 });
  });
  return () => {
    const holder = readHolder(file);
    if (holder?.pid === me.pid && holder.startedAt === me.startedAt) rmSync(file, { force: true });
  };
}
