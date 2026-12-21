// What works one time and for a short while: the ticket that opens a WebSocket, and the code that pairs a device.
import { randomBytes, randomInt } from 'node:crypto';

const TICKET_MS = 30_000;
export const PAIRING_CODE_MS = 5 * 60_000;
const WRONG_CODES = 5;
const BLOCK_MS = 60_000;
/** Without the letters and numbers that look alike, because a person may copy the code by hand. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const CODE_LENGTH = 10;

export class Tickets {
  private readonly tickets = new Map<string, { deviceId: string; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  issue(deviceId: string): string {
    for (const [ticket, { expiresAt }] of this.tickets) if (expiresAt < this.now()) this.tickets.delete(ticket);
    const ticket = randomBytes(32).toString('base64url');
    this.tickets.set(ticket, { deviceId, expiresAt: this.now() + TICKET_MS });
    return ticket;
  }

  /** The device a ticket belongs to. The ticket stops working, also when it was too old. */
  use(ticket: string): string | null {
    const found = this.tickets.get(ticket);
    this.tickets.delete(ticket);
    return found && found.expiresAt >= this.now() ? found.deviceId : null;
  }
}

const plainCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export type PairingCode = { code: string; expiresAt: string };
/** `by` is the device that asked for the code. `appWindow` says that the code is for the window that "pnpm hatstand" opens. */
type CodeUse = { by?: string; appWindow: boolean };

export class PairingCodes {
  private readonly codes = new Map<string, CodeUse & { expiresAt: number }>();
  private wrongAt: number[] = [];
  private blockedUntil = 0;

  constructor(private readonly now: () => number = Date.now) {}

  issue({ by, appWindow }: CodeUse = { appWindow: false }): PairingCode {
    const letters = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    const expiresAt = this.now() + PAIRING_CODE_MS;
    this.codes.set(letters, { expiresAt, by, appWindow });
    return { code: `${letters.slice(0, 5)}-${letters.slice(5)}`, expiresAt: new Date(expiresAt).toISOString() };
  }

  /** A device that was removed cannot come back with a code it made before. */
  cancelOf(deviceId: string): void {
    for (const [letters, { by }] of this.codes) if (by === deviceId) this.codes.delete(letters);
  }

  use(code: string): { appWindow: boolean } | 'wrong' | 'blocked' {
    if (this.now() < this.blockedUntil) return 'blocked';
    const letters = plainCode(code);
    const found = this.codes.get(letters);
    this.codes.delete(letters);
    if (found && found.expiresAt >= this.now()) return { appWindow: found.appWindow };
    this.wrongAt = [...this.wrongAt.filter((at) => this.now() - at < BLOCK_MS), this.now()];
    if (this.wrongAt.length >= WRONG_CODES) {
      this.blockedUntil = this.now() + BLOCK_MS;
      this.wrongAt = [];
    }
    return 'wrong';
  }
}
