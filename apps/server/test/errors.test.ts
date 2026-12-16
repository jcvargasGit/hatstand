import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HatstandError } from '../src/core/errors';
import { toCallError } from '../src/transport/errors';

const systemError = Object.assign(new Error("ENOENT: no such file or directory, open '/Users/someone/secret'"), { code: 'ENOENT', errno: -2, syscall: 'open' });
const zodError = z.string().safeParse(1).error;

describe('what a caller learns from an error', () => {
  it('is the message of a refusal', () => {
    expect(toCallError(new Error('This client has a live session.'), () => {})).toEqual({ code: 'REFUSED', message: 'This client has a live session.' });
  });

  it('is the code of an error that has one', () => {
    expect(toCallError(new HatstandError('KEYS_LOCKED', 'The keys are closed.'), () => {})).toEqual({ code: 'KEYS_LOCKED', message: 'The keys are closed.' });
  });

  it.each([
    ['of the system', systemError],
    ['of Zod', zodError],
    ['of the language', new TypeError("Cannot read properties of undefined (reading '/Users/someone')")],
    ['that is not an error', '/Users/someone'],
  ])('is only a number for one %s, and the log has the rest', (_name, error) => {
    const logged: [string, unknown][] = [];
    const answer = toCallError(error, (incident, bug) => logged.push([incident, bug]));
    expect(answer.code).toBe('INTERNAL');
    expect(JSON.stringify(answer)).not.toContain('/Users');
    expect(logged).toEqual([[answer.incident, error]]);
  });
});
