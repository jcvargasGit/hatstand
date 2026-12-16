import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = { name?: string; run?: string; if?: string };
type Workflow = { on: Record<string, unknown>; jobs: Record<string, { if?: string; steps: Step[] }> };

const workflow = parse(readFileSync(join(__dirname, '../../.github/workflows/ci.yml'), 'utf8')) as Workflow;
const runsOf = (job: string) => (workflow.jobs[job]?.steps ?? []).flatMap((step) => (step.run ? [step.run] : []));

describe('CI workflow', () => {
  it('keeps the job names that the checks of a pull request are known by', () => {
    expect(Object.keys(workflow.jobs)).toEqual(['checks', 'server-only', 'browser', 'macos', 'linux']);
  });

  it('runs lint, types, unit tests and the build on every event', () => {
    const always = (workflow.jobs.checks?.steps ?? []).filter((step) => !step.if).flatMap((step) => (step.run ? [step.run] : []));
    expect(workflow.jobs.checks?.if).toBeUndefined();
    expect(always).toEqual(expect.arrayContaining(['pnpm lint', 'pnpm type-check', 'pnpm test', 'pnpm build']));
  });

  it('tests the server on a computer with no Electron', () => {
    const runs = runsOf('server-only');
    expect(runs[0]).toContain('--filter @hatstand/server...');
    expect(runs.some((run) => run.startsWith('! ') && run.includes('electron'))).toBe(true);
    expect(runs).toContain('pnpm --filter @hatstand/server test');
  });

  it('tests the web app in a browser', () => {
    expect(runsOf('browser')).toContain('pnpm test:browser');
  });

  it('can be started by hand', () => {
    expect(Object.keys(workflow.on)).toEqual(expect.arrayContaining(['push', 'pull_request', 'workflow_dispatch']));
  });

  it('runs macOS and the window of Electron only when started by hand', () => {
    for (const job of ['macos', 'linux']) expect(workflow.jobs[job]?.if).toBe("github.event_name == 'workflow_dispatch'");
    expect(runsOf('linux')).toContain('pnpm test:e2e');
    for (const job of ['checks', 'server-only', 'browser']) expect(runsOf(job)).not.toContain('pnpm test:e2e');
  });
});
