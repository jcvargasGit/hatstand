// The server as a person starts it: a process of its own, with its settings in the environment.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

const REPO = join(import.meta.dirname, '../../../..');
const SERVER = join(REPO, 'apps/server');
const run = promisify(execFile);

export type ServerProcess = { url: string; output(): string; child: ChildProcess; exit: Promise<number | null> };

export const serverEnv = (userHome: string, env: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  PATH: process.env.PATH,
  HATSTAND_PATH: process.env.PATH,
  HOME: userHome,
  TMPDIR: process.env.TMPDIR,
  HATSTAND_PORT: '0',
  ...env,
});

/** Starts a process of the server, and waits until it says its address, or fails with what it wrote. */
export function startProcess(env: NodeJS.ProcessEnv, entry = ['src/main.ts']): Promise<ServerProcess> {
  const child = spawn(process.execPath, ['--import', 'tsx', ...entry], { cwd: SERVER, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let written = '';
  const exit = new Promise<number | null>((resolve) => child.on('exit', (code) => resolve(code)));
  return new Promise((resolve, reject) => {
    const read = (data: Buffer) => {
      written += data.toString();
      const url = written.match(/running at (http:\/\/\S+)/)?.[1];
      if (url) resolve({ url, output: () => written, child, exit });
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    void exit.then(() => reject(new Error(written)));
  });
}

/** Runs one of the scripts of package.json, as "pnpm <name>" does. */
export async function runScript(name: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  const { stdout } = await run(process.execPath, [join(REPO, 'scripts/server.mjs'), name.replace('server:', ''), ...args], { env });
  return stdout.trim();
}
