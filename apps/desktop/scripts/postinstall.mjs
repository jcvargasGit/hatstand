// Downloads Electron. It only warns when it fails, so that tests and builds still work on a machine without internet.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const FIVE_MINUTES_MS = 300_000;
const installer = join(dirname(createRequire(import.meta.url).resolve('electron/package.json')), 'install.js');

const { status } = spawnSync(process.execPath, [installer], { stdio: 'inherit', timeout: FIVE_MINUTES_MS });
if (status !== 0) console.warn('hatstand: Electron could not be downloaded. The app will not open until `node apps/desktop/scripts/postinstall.mjs` succeeds. Tests and builds still work.');
