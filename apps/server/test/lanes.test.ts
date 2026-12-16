import { describe, expect, it } from 'vitest';
import { limitRuns, type AgentRunner } from '../src/core/agent-run';
import { Lanes } from '../src/core/lanes';
import { createSessionService } from '../src/services/sessions';
import { TerminalSizes, isWrittenByTheTerminal } from '../src/services/terminal-sizes';
import { makeHome } from './helpers/home';
import { fakeServiceDeps, makeServiceContext } from './helpers/services';

const settle = () => new Promise((done) => setTimeout(done, 0));

/** Work that the test finishes by hand, and a record of when each one started and ended. */
function workshop() {
  const record: string[] = [];
  const finishing = new Map<string, () => void>();
  const work = (name: string) => () =>
    new Promise<string>((resolve) => {
      record.push(name);
      finishing.set(name, () => {
        record.push(`${name} done`);
        resolve(name);
      });
    });
  return { record, work, finish: async (name: string) => (finishing.get(name)?.(), settle()) };
}

describe('a lane', () => {
  it('runs what must go alone one at a time, in order', async () => {
    const { record, work, finish } = workshop();
    const lanes = new Lanes();
    const asked = ['one', 'two', 'three'].map((name) => lanes.alone('task', work(name)));
    await settle();
    expect(record).toEqual(['one']);
    for (const name of ['one', 'two', 'three']) await finish(name);
    expect(await Promise.all(asked)).toEqual(['one', 'two', 'three']);
    expect(record).toEqual(['one', 'one done', 'two', 'two done', 'three', 'three done']);
  });

  it('goes on after a failure, and says it to who asked', async () => {
    const lanes = new Lanes();
    const failing = lanes.alone('task', () => Promise.reject(new Error('No.')));
    const next = lanes.alone('task', () => 'next');
    await expect(failing).rejects.toThrow('No.');
    expect(await next).toBe('next');
  });

  it('keeps removing a client apart from the work of its tasks, and the tasks apart from nobody else', async () => {
    const { record, work, finish } = workshop();
    const lanes = new Lanes();
    void lanes.forTask({ id: 'a', companyId: 'acme' }, work('task a'));
    void lanes.forTask({ id: 'b', companyId: 'acme' }, work('task b'));
    void lanes.forClient('acme', work('remove acme'));
    void lanes.forTask({ id: 'c', companyId: 'acme' }, work('task c'));
    void lanes.forClient('globex', work('remove globex'));
    await settle();
    expect([...record].sort()).toEqual(['remove globex', 'task a', 'task b']);
    await finish('task a');
    expect(record).not.toContain('remove acme');
    await finish('task b');
    expect(record).toContain('remove acme');
    expect(record).not.toContain('task c');
    await finish('remove acme');
    expect(record).toContain('task c');
  });
});

describe('the limit of questions to an agent', () => {
  it('runs two at once, and one that is cancelled while it waits never starts', async () => {
    const { record, work, finish } = workshop();
    const runner: AgentRunner = async (name) => ({ stdout: await work(name)() });
    const limited = limitRuns(2)(runner);
    const ask = (name: string, signal = new AbortController().signal) => limited(name, { args: [], env: {} }, '/', signal);
    const cancelling = new AbortController();
    const asked = [ask('one'), ask('two'), ask('three', cancelling.signal), ask('four')];
    await settle();
    expect(record).toEqual(['one', 'two']);
    cancelling.abort();
    expect(await asked[2]).toEqual({ stdout: '', failure: 'cancelled' });
    await finish('one');
    expect(record).toEqual(['one', 'two', 'one done', 'four']);
    await finish('two');
    await finish('four');
    expect(record).not.toContain('three');
  });
});

describe('the size of a terminal open on two pages', () => {
  const small = { cols: 80, rows: 20 };
  const large = { cols: 200, rows: 60 };

  it('follows the last one that asks until someone types, and then that one', () => {
    const sizes = new TerminalSizes(() => true);
    expect(sizes.asks('s', 'laptop', large)).toBe(true);
    expect(sizes.asks('s', 'tablet', small)).toBe(true);
    expect(sizes.typed('s', 'laptop')).toEqual(large);
    expect(sizes.typed('s', 'laptop')).toBeNull();
    expect(sizes.asks('s', 'tablet', small)).toBe(false);
    expect(sizes.typed('s', 'tablet')).toEqual(small);
  });

  it('stops following a page that is gone', () => {
    const gone = new Set<string>();
    const sizes = new TerminalSizes((page) => !gone.has(page));
    sizes.asks('s', 'laptop', large);
    sizes.typed('s', 'laptop');
    gone.add('laptop');
    expect(sizes.asks('s', 'tablet', small)).toBe(true);
  });

  it.each([
    ['\x1b[?1;2c', true],
    ['\x1b[12;40R', true],
    ['\x1b[I', true],
    ['\x1b]11;rgb:1414/1818/1f1f\x1b\\', true],
    ['a', false],
    ['\r', false],
    ['\x1b[A', false],
    ['\x1b', false],
  ])('knows that %j was %s written by the terminal itself', (data, expected) => {
    expect(isWrittenByTheTerminal(data)).toBe(expected);
  });
});

it('stopping a session answers at once, also while its task waits for something else', async () => {
  const home = makeHome();
  const { ctx } = makeServiceContext(home);
  const deps = fakeServiceDeps();
  const service = createSessionService(ctx, deps);
  let finish = () => {};
  const copying = ctx.lanes.forTask({ id: 't', companyId: 'acme' }, () => new Promise<void>((done) => (finish = done)));
  await settle();
  await service.stopSession('a-session');
  expect(deps.sessions.stop).toHaveBeenCalledWith('a-session');
  finish();
  await copying;
  home.remove();
});
