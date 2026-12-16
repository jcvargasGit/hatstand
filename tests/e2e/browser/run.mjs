// Runs the browser suites in order and stops at the first one that fails. They use the Chrome or Chromium of this computer, with no window.
// Name suites to run only those: node tests/e2e/browser/run.mjs connection
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SUITES = ['connection', 'addresses', 'flows', 'new-task', 'devices'];
const here = dirname(fileURLToPath(import.meta.url));

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !SUITES.includes(name));
if (unknown.length > 0) {
  console.error(`Unknown suite: ${unknown.join(', ')}. The suites are: ${SUITES.join(', ')}.`);
  process.exit(2);
}

const run = (command, args) => spawnSync(command, args, { cwd: resolve(here, '../../..'), stdio: 'inherit' }).status ?? 1;

if (run('pnpm', ['--silent', '--filter', '@hatstand/web', 'build', '--logLevel', 'error']) !== 0) {
  console.error('The web app could not be built.');
  process.exit(1);
}
for (const suite of wanted.length > 0 ? wanted : SUITES) {
  console.log(`\n▶ ${suite}`);
  const status = run(process.execPath, [join(here, `${suite}.mjs`)]);
  if (status !== 0) {
    console.error(`\n✖ ${suite} failed.`);
    process.exit(status);
  }
}
console.log('\n✔ All browser suites passed.');
