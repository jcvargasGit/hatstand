import type { CallError, ErrorCode } from '@hatstand/contract/protocol';

/** NOT_CONNECTED: the call never left this page. UNKNOWN_RESULT: it left, and the connection was lost before its answer. */
export type FailureCode = ErrorCode | 'NOT_CONNECTED' | 'UNKNOWN_RESULT';

export class CallFailed extends Error {
  constructor(
    readonly code: FailureCode,
    message: string,
  ) {
    super(message);
    this.name = 'CallFailed';
  }
}

export const notConnected = () => new CallFailed('NOT_CONNECTED', 'There is no connection with Hatstand, so nothing changed. Try again when it returns.');
export const unknownResult = () => new CallFailed('UNKNOWN_RESULT', 'The connection was lost before the answer. Check whether the change was made before you repeat it.');

export function failureOf(error: CallError): CallFailed {
  if (error.code === 'INTERNAL') return new CallFailed('INTERNAL', `Something went wrong. The log of the server has the details, with the number ${error.incident ?? 'unknown'}.`);
  return new CallFailed(error.code, error.issues?.[0]?.message ?? error.message);
}

export const isConnectionFailure = (error: unknown): boolean => error instanceof CallFailed && (error.code === 'NOT_CONNECTED' || error.code === 'UNKNOWN_RESULT');
