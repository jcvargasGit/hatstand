// When a call needs the keys and they are closed, the page asks for the passphrase once and makes the call again.
type Asking = { resolve(opened: boolean): void };

let asking: Asking | null = null;
let answer: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const unlockRequest = {
  isAsking: () => asking !== null,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Says whether the keys are open now. Calls that arrive together share one window. */
  ask: (): Promise<boolean> => {
    if (listeners.size === 0) return Promise.resolve(false);
    answer ??= new Promise<boolean>((resolve) => {
      asking = { resolve };
      tell();
    });
    return answer;
  },
  finish: (opened: boolean) => {
    asking?.resolve(opened);
    asking = null;
    answer = null;
    tell();
  },
};
