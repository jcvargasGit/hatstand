import type { ErrorCode } from '@hatstand/contract/protocol';

/** An error whose code the web app acts on. Any other Error of a service is a refusal with a message for the person. */
export class HatstandError extends Error {
  constructor(
    readonly kind: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'HatstandError';
  }
}
