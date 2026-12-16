import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = { name?: string; run?: string; if?: string };
type Workflow = { on: Record<string, unknown>; jobs: Record<string, { env?: Record<string, string>; steps: Step[] }> };

const workflow = parse(readFileSync(join(__dirname, '../../.github/workflows/ci.yml'), 'utf8')) as Workflow;
const linux = workflow.jobs.linux;
const runsOf = (job: string) => (workflow.jobs[job]?.steps ?? []).flatMap((step) => (step.run ? [step.run] : []));

describe('CI workflow', () => {
  it('keeps the job names that the checks of a pull request are known by', () => {
    expect(Object.keys(workflow.jobs)).toEqual(['macos', 'linux', 'server-only', 'without-desktop', 'browser']);
  });

  it('runs lint, types, unit tests and the build on every event, on both systems', () => {
    for (const job of ['macos', 'linux']) {
      const always = (workflow.jobs[job]?.steps ?? []).filter((step) => !step.if).flatMap((step) => (step.run ? [step.run] : []));
      expect(always).toEqual(expect.arrayContaining(['pnpm lint', 'pnpm type-check', 'pnpm test', 'pnpm build']));
    }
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

  it('runs the end-to-end tests only for a run by hand or a pull request that Dependabot did not open', () => {
    const condition = linux?.env?.RUN_E2E ?? '';
    expect(condition).toContain("github.event_name == 'workflow_dispatch'");
    expect(condition).toContain("github.event_name == 'pull_request'");
    expect(condition).toContain("github.event.pull_request.user.login != 'dependabot[bot]'");
    expect(condition).not.toContain("'push'");

    const e2e = linux?.steps.find((step) => step.run === 'pnpm test:e2e');
    expect(e2e?.if).toBe("env.RUN_E2E == 'true'");
    expect(runsOf('macos')).not.toContain('pnpm test:e2e');
  });
});
