// Runs the Hatstand server and its commands: open, start, sandbox, pair, devices, token, check, backup.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { withLocalEnv } from './local-env.mjs';

const root = resolve(import.meta.dirname, '..');
const server = resolve(root, 'apps/server');
const [command = 'start', ...args] = process.argv.slice(2);

const entries = { open: ['src/main.ts', '--open'], start: ['src/main.ts'], sandbox: ['sandbox/main.ts'] };
// Where only the server is installed, there is nothing to build the web app with, and the server starts without it.
if (command in entries && existsSync(resolve(root, 'apps/web/node_modules'))) {
  const { status } = spawnSync('pnpm', ['--filter', '@hatstand/web', 'build'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  if (status !== 0) {
    console.error('The web app could not be built.');
    process.exit(status ?? 1);
  }
}

// The sandbox has a world of its own, and a backup says its folders.
const usesLocalEnv = !['sandbox', 'backup'].includes(command);
let env;
try {
  env = usesLocalEnv ? withLocalEnv(process.env, resolve(root, '.env.local')) : process.env;
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const entry = command in entries ? [...entries[command], ...args] : ['src/cli/main.ts', command, ...args];
const child = spawn(process.execPath, ['--import', 'tsx', ...entry], { cwd: server, stdio: 'inherit', env });
// With Ctrl+C the terminal tells both processes. Any other way of stopping tells only this one.
process.on('SIGINT', () => {});
process.on('SIGTERM', () => child.kill('SIGTERM'));
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
