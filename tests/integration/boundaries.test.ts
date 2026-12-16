import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findProblems, RULES } from './boundaries';

const root = resolve(__dirname, '../..');

describe('who can import what', () => {
  it('has a rule for every package', () => {
    const packages = ['apps', 'packages'].flatMap((folder) => readdirSync(join(root, folder)).filter((name) => !name.startsWith('.')).map((name) => `${folder}/${name}`));
    expect(packages.sort()).toEqual(Object.keys(RULES).sort());
  });

  it.each(Object.entries(RULES))('%s follows its rule', (name, rule) => {
    expect(findProblems(root, name, rule)).toEqual([]);
  });
});

describe('the check itself', () => {
  let fake: string;
  beforeEach(() => {
    fake = mkdtempSync(join(tmpdir(), 'hatstand-boundaries-'));
  });
  afterEach(() => rmSync(fake, { recursive: true, force: true }));

  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(fake, file)), { recursive: true });
    writeFileSync(join(fake, file), text);
  };
  const problems = (name: string, code: string, dependencies: Record<string, string> = {}) => {
    write(`${name}/package.json`, JSON.stringify({ dependencies }));
    write(`${name}/src/deep/file.ts`, code);
    return findProblems(fake, name, RULES[name]!);
  };

  it.each([
    ['import', "import { app } from 'electron';"],
    ['import type', "import type { App } from 'electron';"],
    ['import()', "const app = await import('electron');"],
    ['require', "const app = require('electron');"],
    ['require.resolve', "const app = require.resolve('electron');"],
    ['export from', "export * from 'electron';"],
    ['the type import()', "type App = import('electron').App;"],
    ['a part of Electron', "import { app } from 'electron/main';"],
  ])('finds Electron in the server, written as %s', (_kind, code) => {
    const [problem, ...others] = problems('apps/server', code);
    expect(others).toEqual([]);
    expect(problem).toMatch(/^apps\/server\/src\/deep\/file\.ts: electron.* is Electron$/);
  });

  it('finds the server in the web app, by its name and by a path that leaves the package', () => {
    expect(problems('apps/web', "import { Store } from '@hatstand/server/container';")).toEqual(['apps/web/src/deep/file.ts: @hatstand/server/container is not allowed here']);
    expect(problems('apps/web', "import { Store } from '../../../server/src/core/store';")).toEqual(['apps/web/src/deep/file.ts: ../../../server/src/core/store leaves its package']);
  });

  it('finds Node in the contract', () => {
    expect(problems('packages/contract', "import { join } from 'node:path';")).toEqual(['packages/contract/src/deep/file.ts: node:path is Node']);
  });

  it('finds the server and the web app in the desktop app', () => {
    expect(problems('apps/desktop', "import { createHatstand } from '@hatstand/server/container';")).toHaveLength(1);
    expect(problems('apps/desktop', '', { '@hatstand/web': 'workspace:*' })).toEqual(['apps/desktop/package.json: @hatstand/web is not allowed here']);
  });

  it('finds a wrong dependency in package.json', () => {
    expect(problems('apps/web', '', { '@hatstand/server': 'workspace:*' })).toEqual(['apps/web/package.json: @hatstand/server is not allowed here']);
    expect(problems('apps/server', '', { 'electron-builder': '1.0.0' })).toEqual(['apps/server/package.json: electron-builder is Electron']);
  });

  it('accepts what is allowed', () => {
    expect(problems('apps/web', "import type { Bridge } from '@hatstand/contract/api';\nimport { useState } from 'react';\nimport './style.css';", { '@hatstand/contract': 'workspace:*' })).toEqual([]);
  });
});
