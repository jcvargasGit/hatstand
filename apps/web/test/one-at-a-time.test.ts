import { describe, expect, it } from 'vitest';
import { oneAtATime } from '../src/lib/one-at-a-time';

describe('a slow read asked many times', () => {
  it('has one on its way and one waiting, and everyone gets one that started after asking', async () => {
    const finish: (() => void)[] = [];
    const read = oneAtATime(() => new Promise<void>((resolve) => finish.push(resolve)));
    const asked = [read(), read(), read()];
    expect(finish).toHaveLength(1);
    finish[0]?.();
    await asked[0];
    await new Promise((done) => setTimeout(done, 0));
    expect(finish).toHaveLength(2);
    finish[1]?.();
    await Promise.all(asked);
    expect(finish).toHaveLength(2);
  });

  it('works again after one fails', async () => {
    let fails = true;
    const read = oneAtATime(async () => {
      if (fails) throw new Error('No.');
    });
    await expect(read()).rejects.toThrow('No.');
    fails = false;
    await read();
  });
});
