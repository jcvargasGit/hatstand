import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { backUp } from '../core/backup';
import { expandUserPath } from '../core/paths';

/** Where the person is. The scripts of pnpm run in the folder of the repository. */
const here = () => process.env.INIT_CWD ?? process.cwd();

export async function backupCommand(args: string[], userHome: string, now = new Date()): Promise<string> {
  const { values } = parseArgs({ args, options: { from: { type: 'string' }, to: { type: 'string' } } });
  if (!values.from) throw new Error('Say which folder to copy: pnpm server:backup --from <folder> [--to <folder>]');
  const from = resolve(here(), expandUserPath(values.from, userHome));
  const to = values.to ? resolve(here(), expandUserPath(values.to, userHome)) : `${from}-backup-${now.toISOString().slice(0, 19).replaceAll(':', '-')}`;
  const { files } = await backUp(from, to, now);
  return `Copied and compared ${files} files and folders.\nThe copy is in ${to}`;
}
