import type { StayAwakeMode } from '@hatstand/contract/schemas';

/** Keeps the screen on until it is told to stop. Electron has one, and the server runs a command of the system. */
export type SleepBlocker = {
  /** Null when this computer has no way to stay awake. */
  start(type: 'prevent-display-sleep'): number | null;
  stop(id: number): void;
};

export const shouldStayAwake = (mode: StayAwakeMode, liveSessions: number) => mode === 'always' || (mode === 'sessions' && liveSessions > 0);

export class StayAwake {
  private blockerId: number | null = null;

  constructor(private readonly blocker: SleepBlocker) {}

  get active(): boolean {
    return this.blockerId !== null;
  }

  apply(keepAwake: boolean): void {
    if (keepAwake && this.blockerId === null) this.blockerId = this.blocker.start('prevent-display-sleep');
    if (!keepAwake && this.blockerId !== null) {
      this.blocker.stop(this.blockerId);
      this.blockerId = null;
    }
  }
}
