// Makes the made-up world of the sandbox in one folder: the data of a client, the repositories, and the stand-ins for what is outside.
import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { basename, delimiter, join } from 'node:path';
import { SANDBOX_FOLDER } from '../src/config';
import type { HatstandPorts } from '../src/container';
import { dataPaths } from '../src/core/paths';
import type { ShellTools } from '../src/core/shell';
import { Store } from '../src/core/store';
import type { Keychain } from '../src/platform/keychain';
import { createRemotes, git, writeSandboxGit } from './remotes';
import { sandboxFetch } from './services';

export const SANDBOX_PORT = 4318;

const NO_KEYCHAIN = async () => {
  throw new Error('The sandbox never uses the keychain.');
};
export const noKeychain = (): Keychain => ({ read: NO_KEYCHAIN, save: NO_KEYCHAIN, remove: NO_KEYCHAIN });

export type SandboxWorld = {
  home: string;
  userHome: string;
  keyFile: string;
  remotes: string;
  log: string;
  ports: Pick<HatstandPorts, 'fetch' | 'trash'> & { tools: ShellTools };
};

function writeCommand(bin: string, name: string, script: string): void {
  const file = join(bin, name);
  writeFileSync(file, `#!/bin/sh\n${script}\n`);
  chmodSync(file, 0o755);
}

function seedClient(home: string, code: string): void {
  const store = new Store(dataPaths(home));
  if (store.listCompanies().length > 0) return;
  const notes = join(code, 'acme-notes');
  mkdirSync(notes, { recursive: true });
  git(notes, ['init', '-q', '-b', 'main']);
  writeFileSync(join(notes, 'README.md'), '# acme-notes\n\nA made-up repository for trying Hatstand.\n');
  git(notes, ['add', '.']);
  git(notes, ['commit', '-q', '-m', 'Start the made-up repository']);
  const company = store.createCompany('Acme', '#3b82f6', 'existing');
  store.saveCompany({ ...company, rootDir: code, projects: [{ id: 'acme-notes', name: 'acme-notes', path: notes }] });
  store.createTask({
    companyId: company.id,
    title: 'Try a session with the fake agent',
    description: 'Start a session. The terminal shows the fake agent, which repeats what you type.',
    projectIds: ['acme-notes'],
  });
}

export function prepareSandbox({ root = SANDBOX_FOLDER, fresh = false, seed = true, slowMs }: { root?: string; fresh?: boolean; seed?: boolean; slowMs?: number } = {}): SandboxWorld {
  if (fresh) rmSync(root, { recursive: true, force: true });
  const inside = (...parts: string[]) => {
    const folder = join(root, ...parts);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    return folder;
  };
  const [home, userHome, bin, remotes, log, trash] = [inside('data'), inside('user'), inside('bin'), inside('remotes'), inside('log'), inside('trash')];
  const keyFile = join(root, 'key');
  if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString('base64'), { mode: 0o600 });
  const gitSettings = join(userHome, '.gitconfig');
  if (!existsSync(gitSettings)) writeFileSync(gitSettings, '[user]\n\tname = Sandbox\n\temail = sandbox@example.com\n[init]\n\tdefaultBranch = main\n');

  createRemotes(remotes);
  writeSandboxGit(bin, remotes);
  writeCommand(bin, 'claude', `HATSTAND_SANDBOX_LOG="${log}" exec "${process.execPath}" "${join(__dirname, 'fake-agent.cjs')}" "$@"`);
  // What the server opens is written down, and no window appears.
  for (const name of ['code', 'open', 'xdg-open']) writeCommand(bin, name, `echo "${name} $*" >> "${log}/opened.txt"`);
  if (seed) seedClient(home, inside('user', 'code'));

  return {
    home,
    userHome,
    keyFile,
    remotes,
    log,
    ports: {
      fetch: sandboxFetch(remotes, slowMs),
      trash: async (path) => renameSync(path, join(trash, `${readdirSync(trash).length}-${basename(path)}`)),
      tools: { path: [bin, process.env.PATH ?? '/usr/bin:/bin'].join(delimiter), nodePath: process.execPath },
    },
  };
}
