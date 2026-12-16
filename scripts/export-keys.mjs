// Brings the keys of the Electron app to the running server. See "The real data" in specs/001-monorepo-and-server.md.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const desktop = resolve(import.meta.dirname, '../apps/desktop');
const build = spawnSync('pnpm', ['exec', 'electron-vite', 'build', '--logLevel', 'error'], { cwd: desktop, stdio: ['ignore', 'ignore', 'inherit'] });
if (build.status !== 0) process.exit(build.status ?? 1);
const electron = createRequire(resolve(desktop, 'package.json'))('electron');
const { status } = spawnSync(electron, [resolve(desktop, 'out/main/export-keys.js'), ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(status ?? 1);
