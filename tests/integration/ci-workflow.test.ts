import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = { name?: string; run?: string };
type Workflow = { on: Record<string, unknown>; jobs: Record<string, { 'runs-on': string; steps: Step[] }> };

const workflow = parse(readFileSync(join(__dirname, '../../.github/workflows/ci.yml'), 'utf8')) as Workflow;
const runsOf = (job: string) => (workflow.jobs[job]?.steps ?? []).flatMap((step) => (step.run ? [step.run] : []));

describe('CI workflow', () => {
  it('covers the server and the web app, only on Linux', () => {
    expect(Object.keys(workflow.jobs)).toEqual(['server', 'web', 'browser']);
    for (const job of Object.values(workflow.jobs)) expect(job['runs-on']).toMatch(/^ubuntu/);
  });

  it('tests the server on a computer with no Electron', () => {
    const runs = runsOf('server');
    expect(runs[0]).toContain('--filter @hatstand/server...');
    expect(runs.some((run) => run.startsWith('! ') && run.includes('electron'))).toBe(true);
    expect(runs).toEqual(expect.arrayContaining(['pnpm --filter @hatstand/server type-check', 'pnpm --filter @hatstand/server test']));
  });

  it('checks the rest without installing the window', () => {
    for (const job of ['web', 'browser']) expect(runsOf(job)[0]).toContain("--filter '!@hatstand/desktop'");
    expect(runsOf('web')).toContain('pnpm lint');
    for (const project of ['@hatstand/contract', '@hatstand/web', 'integration']) expect(runsOf('web').at(-1)).toContain(`--project ${project}`);
    expect(runsOf('browser')).toContain('pnpm test:browser');
  });

  it('can be started by hand', () => {
    expect(Object.keys(workflow.on)).toEqual(expect.arrayContaining(['push', 'pull_request', 'workflow_dispatch']));
  });
});
