// What Hatstand saved with the full path of a folder that it then moved, such as the folder of a renamed area:
// the folder a session runs in, and the files and folders recorded as changed outside git.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import type { DataPaths } from './paths';

export type FolderMove = { from: string; to: string };
type WriteFile = (path: string, content: string) => void;

const realFolder = (path: string): string => (existsSync(dirname(path)) ? join(realpathSync(dirname(path)), basename(path)) : path);

/** The move as it is saved: with the path as Hatstand builds it, and with its links resolved. */
export const savedForms = (move: FolderMove): FolderMove[] => {
  const real = { from: realFolder(move.from), to: realFolder(move.to) };
  return real.from === move.from ? [move] : [move, real];
};

const movedPath = (path: string, moves: FolderMove[]): string => {
  const move = moves.find(({ from }) => path === from || path.startsWith(`${from}${sep}`));
  return move ? `${move.to}${path.slice(move.from.length)}` : path;
};

function repoint(value: unknown, moves: FolderMove[]): unknown {
  if (typeof value === 'string') return movedPath(value, moves);
  if (Array.isArray(value)) return value.map((item) => repoint(item, moves));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [movedPath(key, moves), repoint(item, moves)]));
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

function rewriteJsonFiles(dir: string, change: (content: unknown) => unknown, write: WriteFile): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).filter((item) => item.endsWith('.json'))) {
    const content = readJson(join(dir, name));
    if (content === undefined) continue;
    const next = JSON.stringify(change(content));
    if (next !== JSON.stringify(content)) write(join(dir, name), next);
  }
}

/** A session that ran in the moved folder runs in the new one, where its agent has no conversation to resume. */
function repointSession(content: unknown, moves: FolderMove[]): unknown {
  if (content === null || typeof content !== 'object' || !('cwd' in content) || typeof content.cwd !== 'string') return content;
  const cwd = movedPath(content.cwd, moves);
  return cwd === content.cwd ? content : { ...content, cwd, newConversation: true };
}

export function repointMovedFolders(paths: DataPaths, moves: FolderMove[], write: WriteFile): void {
  if (moves.length === 0) return;
  rewriteJsonFiles(paths.sessionsDir, (content) => repointSession(content, moves), write);
  rewriteJsonFiles(dirname(paths.taskChangesFile('any')), (content) => repoint(content, moves), write);
}
