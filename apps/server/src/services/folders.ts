import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { FolderEntry, HatstandApi } from '@hatstand/contract/api';
import { HatstandError } from '../core/errors';
import type { ServiceContext } from './context';

export type FolderService = Pick<HatstandApi, 'listFolder'>;

/** A link counts as what it points to. One that points nowhere is left out. */
function kindOf(path: string): FolderEntry['kind'] | null {
  try {
    const found = statSync(path);
    if (found.isDirectory()) return 'directory';
    return found.isFile() ? 'file' : null;
  } catch {
    return null;
  }
}

/** Takes the place of the dialogs of the desktop. It gives names and kinds, never what is inside a file. */
export function createFolderService({ userHome }: Pick<ServiceContext, 'userHome'>): FolderService {
  return {
    listFolder: async (wanted, path = userHome) => {
      let names: string[];
      try {
        names = readdirSync(path);
      } catch (error) {
        const { code } = error as NodeJS.ErrnoException;
        if (code === 'ENOENT') throw new HatstandError('NOT_FOUND', `There is no folder at ${path}.`);
        if (code === 'ENOTDIR') throw new HatstandError('REFUSED', `${path} is a file, not a folder.`);
        throw new HatstandError('REFUSED', `The computer of the server does not let Hatstand read ${path}.`);
      }
      const entries = names
        .map((name) => ({ name, kind: kindOf(join(path, name)) }))
        .filter((entry): entry is FolderEntry => entry.kind === 'directory' || (wanted === 'file' && entry.kind === 'file'))
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
      const parent = dirname(path);
      return { path, parent: parent === path ? null : parent, entries };
    },
  };
}
