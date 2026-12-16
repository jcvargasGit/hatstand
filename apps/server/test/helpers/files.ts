import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Every file of a folder with its content, to see whether something changed. */
export function filesWithContent(folder: string): Record<string, string> {
  if (!existsSync(folder)) return {};
  const visit = (path: string): [string, string][] =>
    readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
      const child = join(path, entry.name);
      if (entry.isDirectory()) return visit(child);
      return entry.isFile() ? [[child, readFileSync(child, 'latin1')]] : [];
    });
  return Object.fromEntries(visit(folder));
}
