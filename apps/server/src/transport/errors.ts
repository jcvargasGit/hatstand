import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { CallError } from '@hatstand/contract/protocol';
import { HatstandError } from '../core/errors';

const LANGUAGE_ERRORS = [TypeError, RangeError, SyntaxError, ReferenceError, EvalError, URIError];

const isOfTheSystem = (error: Error) => 'code' in error || 'errno' in error || 'syscall' in error;
const isBug = (error: unknown) => !(error instanceof Error) || error instanceof z.ZodError || LANGUAGE_ERRORS.some((kind) => error instanceof kind) || isOfTheSystem(error);

/** What the caller learns from an error. A bug gives only a number, and its details go to the log with that number. */
export function toCallError(error: unknown, logBug: (incident: string, error: unknown) => void): CallError {
  if (error instanceof HatstandError) return { code: error.kind, message: error.message };
  if (!isBug(error)) return { code: 'REFUSED', message: (error as Error).message };
  const incident = randomBytes(4).toString('hex');
  logBug(incident, error);
  return { code: 'INTERNAL', message: 'Something went wrong in the server.', incident };
}
