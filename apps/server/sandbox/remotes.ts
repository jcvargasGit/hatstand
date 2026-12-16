// The made-up repositories of the sandbox, in bare repositories on this computer, and the git that reaches only them.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findExecutable } from '../src/core/shell';

export const SANDBOX_REPOSITORIES = {
  'github.com': ['acme/api', 'acme/web', 'acme/docs'],
  'gitlab.com': ['acme/tools', 'acme/platform/deploy'],
} as const;
export type SandboxHost = keyof typeof SANDBOX_REPOSITORIES;
export const SANDBOX_HOSTS = Object.keys(SANDBOX_REPOSITORIES) as SandboxHost[];

const AUTHOR = ['-c', 'user.name=Sandbox', '-c', 'user.email=sandbox@example.com'];
// Git by its own, without the settings of the person.
const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
export const git = (cwd: string, args: string[]): string => execFileSync('git', [...AUTHOR, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export const remoteFolder = (remotes: string, host: string, path: string) => join(remotes, host, `${path}.git`);

function createRemote(remotes: string, host: string, path: string): void {
  const bare = remoteFolder(remotes, host, path);
  if (existsSync(bare)) return;
  mkdirSync(bare, { recursive: true });
  git(bare, ['init', '-q', '--bare', '-b', 'main']);
  const work = mkdtempSync(join(remotes, 'work-'));
  git(work, ['init', '-q', '-b', 'main']);
  writeFileSync(join(work, 'README.md'), `# ${path}\n\nA made-up repository of the Hatstand sandbox.\n`);
  git(work, ['add', '.']);
  git(work, ['commit', '-q', '-m', 'Start the made-up repository']);
  git(work, ['push', '-q', bare, 'main']);
  rmSync(work, { recursive: true, force: true });
}

export function createRemotes(remotes: string): void {
  mkdirSync(remotes, { recursive: true });
  for (const host of SANDBOX_HOSTS) for (const path of SANDBOX_REPOSITORIES[host]) createRemote(remotes, host, path);
}

/**
 * A git that goes first on the path. The commands that use the network reach the folders of the sandbox, and every
 * other way out is closed. The rest of git is the real one, so a repository still says that it comes from GitHub.
 */
export function writeSandboxGit(bin: string, remotes: string): void {
  const real = findExecutable('git', (process.env.PATH ?? '').split(':').filter((dir) => dir !== bin).join(':'));
  if (!real) throw new Error('The sandbox needs git. Install it first.');
  const rewrites = SANDBOX_HOSTS.flatMap((host) => [`https://${host}/`, `git@${host}:`, `ssh://git@${host}/`].map((address) => `-c "url.${remotes}/${host}/.insteadOf=${address}"`));
  mkdirSync(bin, { recursive: true });
  const file = join(bin, 'git');
  writeFileSync(
    file,
    `#!/bin/sh
for word in "$@"; do
  case "$word" in
    clone|fetch|pull|push|ls-remote)
      exec "${real}" -c protocol.allow=never -c protocol.file.allow=always ${rewrites.join(' ')} "$@" ;;
  esac
done
exec "${real}" "$@"
`,
  );
  chmodSync(file, 0o755);
}

export type SandboxPull = { number: number; title: string; sha: string; state: 'open' | 'merged'; failing: boolean };

const ref = (bare: string, name: string): string | null => {
  try {
    return git(bare, ['rev-parse', '--verify', '--quiet', name]);
  } catch {
    return null;
  }
};

/** A pushed branch is a pull request. It is merged when main has it, and its check fails when its last commit says "fail". */
export function readSandboxPull(remotes: string, host: string, path: string, branch: string): SandboxPull | null {
  const bare = remoteFolder(remotes, host, path);
  if (!existsSync(bare) || branch === 'main') return null;
  const sha = ref(bare, `refs/heads/${branch}`);
  if (!sha) return null;
  const branches = git(bare, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n').filter((name) => name !== 'main');
  const title = git(bare, ['log', '-1', '--format=%s', sha]);
  const isMerged = git(bare, ['merge-base', sha, 'main']) === sha;
  return { number: branches.indexOf(branch) + 1, title, sha, state: isMerged ? 'merged' : 'open', failing: /\bfail/i.test(title) };
}
