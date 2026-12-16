// Copies your real clients and tasks into the folder that the server uses for development. Run "pnpm dev:sync".
// The real folder is only read. Sessions and worktrees stay out, so nothing done in
// development can resume a real conversation or delete a real worktree.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const COPIED = ['companies', 'accounts.yaml', 'preferences.yaml'];
const CLEARED = ['sessions', 'run'];

const real = join(homedir(), '.hatstand');
const copy = join(homedir(), '.hatstand-server-dev');
/** Sealed for the server of the real folder, so nothing in the copy could open it. */
const SEALED_ELSEWHERE = 'secrets.v2.enc';

const stop = (message) => {
  console.error(message);
  process.exit(1);
};

function isInUse() {
  try {
    const { pid, startedAt } = JSON.parse(readFileSync(join(copy, 'run', 'server.lock'), 'utf8'));
    // As the server writes it. Another program can have the number of a server that was killed.
    return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' } }).trim() === startedAt;
  } catch {
    return false;
  }
}

const folders = (path) => readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

const withoutWorktrees = (taskFile) => {
  const task = JSON.parse(readFileSync(taskFile, 'utf8'));
  writeFileSync(taskFile, JSON.stringify({ ...task, worktrees: [] }, null, 2));
};

if (!existsSync(real)) stop(`There is nothing to copy: ${real} does not exist.`);
if (isInUse()) stop(`A Hatstand server is using ${copy}. Stop it, then run this again.`);

mkdirSync(copy, { recursive: true, mode: 0o700 });
for (const name of [...COPIED, ...CLEARED]) rmSync(join(copy, name), { recursive: true, force: true });
for (const name of COPIED) {
  if (existsSync(join(real, name))) cpSync(join(real, name), join(copy, name), { recursive: true, filter: (path) => basename(path) !== SEALED_ELSEWHERE });
}

const companiesDir = join(copy, 'companies');
const companies = existsSync(companiesDir) ? folders(companiesDir) : [];
let tasks = 0;
for (const company of companies) {
  const tasksDir = join(companiesDir, company, 'tasks');
  if (!existsSync(tasksDir)) continue;
  for (const file of readdirSync(tasksDir).filter((name) => name.endsWith('.json'))) {
    withoutWorktrees(join(tasksDir, file));
    tasks += 1;
  }
}

console.log(`Copied ${companies.length} clients and ${tasks} tasks to ${copy}. Your real data was not changed.\nOpen it with: pnpm server:start`);
