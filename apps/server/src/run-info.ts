// How the commands of the terminal find the server that is running.
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { folderHolder } from './core/folder-lock';
import { writePrivateFile } from './core/store';

const runInfoSchema = z.object({ pid: z.number(), port: z.number(), url: z.string(), token: z.string() });
export type RunInfo = z.infer<typeof runInfoSchema>;

const fileIn = (home: string) => join(home, 'run', 'server.json');

export const writeRunInfo = (home: string, info: RunInfo): void => writePrivateFile(fileIn(home), JSON.stringify(info));
export const removeRunInfo = (home: string): void => rmSync(fileIn(home), { force: true });

/** The server that runs on a data folder, or null. A file that a killed server left does not count. */
export function readRunInfo(home: string): RunInfo | null {
  try {
    const info = runInfoSchema.parse(JSON.parse(readFileSync(fileIn(home), 'utf8')));
    return folderHolder(home) === info.pid ? info : null;
  } catch {
    return null;
  }
}
