// Runs every command of TESTING.md against a throwaway server.
import { execFileSync } from 'node:child_process';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeHome, type TestHome } from './helpers/home';
import { serverEnv, startProcess, type ServerProcess } from './helpers/process';

const REPO = join(import.meta.dirname, '../../..');
const guide = readFileSync(join(REPO, 'apps/server/TESTING.md'), 'utf8');

type Block = { kind: string; content: string };
const blocks = [...guide.matchAll(/^```([^\n]+)\n([\s\S]*?)^```$/gm)].map(([, kind = '', content = '']): Block => ({ kind, content }));
const commands = blocks.flatMap((block, index) => {
  if (block.kind !== 'bash') return [];
  const next = blocks[index + 1];
  return [{ command: block.content.trim(), expected: next?.kind === 'json expect' ? (JSON.parse(next.content) as Record<string, unknown>) : null }];
});

let home: TestHome;
let env: NodeJS.ProcessEnv;
let server: ServerProcess;
beforeAll(async () => {
  home = makeHome();
  const bin = home.folder('bin');
  // pnpm itself is not what this tests, and it would take a second for each command.
  writeFileSync(join(bin, 'pnpm'), `#!/bin/sh\n[ "$1" = "--filter" ] && exit 0\n[ "$1" = "-s" ] && shift\nname=\${1#server:}\nshift\nexec "${process.execPath}" "${join(REPO, 'scripts/server.mjs')}" "$name" "$@"\n`);
  chmodSync(join(bin, 'pnpm'), 0o755);
  env = serverEnv(home.folder('user'), { HATSTAND_HOME: home.paths.home });
  server = await startProcess({ ...env, HATSTAND_PATH: env.PATH });
  env = { ...env, PATH: `${bin}:${env.PATH}` };
}, 30_000);
afterAll(async () => {
  server.child.kill('SIGTERM');
  await server.exit;
  home.remove();
});

describe('the guide to test by hand', () => {
  it('names only commands that exist', () => {
    const { scripts } = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    const named = [...guide.matchAll(/pnpm (?:-s )?([a-z]+:[a-z-]+)/g)].map(([, name = '']) => name);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !(name in scripts))).toEqual([]);
  });

  it('gives the answers it says', () => {
    // One shell for all of them, because the first one saves the token.
    const script = commands.map(({ command }) => `${command}\necho; echo "-- next --"`).join('\n').replaceAll('http://127.0.0.1:4317', server.url);
    const output = execFileSync('/bin/bash', ['-eu', '-c', script], { env, cwd: home.root, encoding: 'utf8' }).split('-- next --');
    commands.forEach(({ command, expected }, index) => {
      if (expected) expect(JSON.parse(output[index] ?? ''), command).toMatchObject(expected);
      else expect(output[index], command).toBeDefined();
      if (command.includes('echo refused')) expect(output[index], command).toContain('refused');
    });
  }, 60_000);
});
