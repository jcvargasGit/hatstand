import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { newTaskDraftSchema, type NewTaskDraft } from '@hatstand/contract/new-task-draft';
import { writePrivateFile } from './store';

const KEPT_FOR_MS = 24 * 60 * 60 * 1000;

/** Where the tasks being written in a window of their own are kept. */
export type DraftKeeper = {
  has(draftId: string): boolean;
  get(draftId: string): NewTaskDraft | undefined;
  set(draftId: string, draft: NewTaskDraft): void;
  delete(draftId: string): void;
};

/** A tab can close without telling anyone, so the drafts are files, and go away by themselves a day after the last change. */
export function draftFiles(folder: string): DraftKeeper & { removeOld(now?: number): void } {
  const fileOf = (draftId: string) => join(folder, `${draftId}.json`);
  return {
    has: (draftId) => existsSync(fileOf(draftId)),
    get: (draftId) => {
      try {
        return newTaskDraftSchema.parse(JSON.parse(readFileSync(fileOf(draftId), 'utf8')));
      } catch {
        return undefined;
      }
    },
    set: (draftId, draft) => writePrivateFile(fileOf(draftId), JSON.stringify(draft)),
    delete: (draftId) => rmSync(fileOf(draftId), { force: true }),
    removeOld: (now = Date.now()) => {
      if (!existsSync(folder)) return;
      for (const name of readdirSync(folder)) {
        const file = join(folder, name);
        if (now - statSync(file).mtimeMs > KEPT_FOR_MS) rmSync(file, { force: true });
      }
    },
  };
}
