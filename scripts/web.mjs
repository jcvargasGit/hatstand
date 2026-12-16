// Develops the web app: the server with its development data, and the screens with changes at once.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const WEB_ADDRESS = 'http://127.0.0.1:5173';

const origins = [process.env.HATSTAND_ORIGINS, WEB_ADDRESS].filter(Boolean).join(',');
const server = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], { cwd: resolve(root, 'apps/server'), stdio: 'inherit', env: { ...process.env, HATSTAND_ORIGINS: origins } });
const web = spawn('pnpm', ['--filter', '@hatstand/web', 'dev'], { cwd: root, stdio: 'inherit' });
console.log(`The screens being developed are at ${WEB_ADDRESS}. Pair it with the code the server prints, at ${WEB_ADDRESS}/pair#<code>`);

const stop = () => {
  server.kill('SIGTERM');
  web.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => {
  web.kill('SIGTERM');
  process.exitCode = code ?? 1;
});
web.on('exit', () => server.kill('SIGTERM'));
