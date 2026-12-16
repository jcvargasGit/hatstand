import { describe, expect, it, vi } from 'vitest';
import { notConnected, unknownResult } from '../src/lib/connection/call-failed';
import { createPendingSaves } from '../src/lib/connection/pending-saves';

/** A server that can be down, and remembers what it saved. */
function setup() {
  const saves = createPendingSaves();
  const server = { down: null as Error | null, saved: [] as string[] };
  const write = (field: string, text: string) =>
    saves.save(field, async () => {
      if (server.down) throw server.down;
      server.saved.push(text);
      return text;
    });
  return { saves, server, write };
}
const settle = () => new Promise((done) => setTimeout(done, 0));

describe('the texts that save by themselves', () => {
  it('are saved at once when there is a connection', async () => {
    const { saves, server, write } = setup();
    expect(await write('note', 'hello')).toBe('hello');
    expect(server.saved).toEqual(['hello']);
    expect(saves.waiting()).toBe(0);
  });

  it.each([notConnected(), unknownResult()])('wait for the connection after $code, and only the newest of each field is saved, in order', async (down) => {
    const { saves, server, write } = setup();
    const told = vi.fn();
    saves.onWaiting(told);
    server.down = down;
    const first = write('note', 'one');
    const title = write('title', 'Title');
    await settle();
    const second = write('note', 'two');
    await settle();
    expect(saves.waiting()).toBe(2);
    server.down = null;
    saves.retry();
    expect(await Promise.all([first, second, title])).toEqual(['two', 'two', 'Title']);
    expect(server.saved).toEqual(['Title', 'two']);
    expect(saves.waiting()).toBe(0);
    expect(told).toHaveBeenLastCalledWith(0);
  });

  it('keep waiting when the connection is lost again', async () => {
    const { saves, server, write } = setup();
    server.down = notConnected();
    const saving = write('note', 'one');
    await settle();
    saves.retry();
    await settle();
    expect(saves.waiting()).toBe(1);
    server.down = null;
    saves.retry();
    expect(await saving).toBe('one');
  });

  it('say any other problem at once, and do not try again', async () => {
    const { saves, server, write } = setup();
    server.down = new Error('This task no longer exists.');
    await expect(write('note', 'one')).rejects.toThrow('no longer exists');
    expect(saves.waiting()).toBe(0);
  });

  it('never save an older text after a newer one', async () => {
    const saves = createPendingSaves();
    const saved: string[] = [];
    let finishFirst = () => {};
    const first = saves.save('note', () => new Promise<void>((resolve) => (finishFirst = () => { saved.push('one'); resolve(); })));
    const second = saves.save('note', async () => void saved.push('two'));
    await settle();
    expect(saved).toEqual([]);
    finishFirst();
    await Promise.all([first, second]);
    expect(saved).toEqual(['one', 'two']);
  });
});
