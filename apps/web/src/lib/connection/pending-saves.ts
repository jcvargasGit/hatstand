// The texts that save by themselves and could not be saved. They live outside the screens, so leaving one loses nothing.
import { isConnectionFailure } from './call-failed';

type Waiter = { resolve(result: unknown): void; reject(error: unknown): void };
type Field = { send: (() => Promise<unknown>) | null; waiters: Waiter[]; sending: boolean; isStuck: boolean };

export function createPendingSaves() {
  const fields = new Map<string, Field>();
  const listeners = new Set<(waiting: number) => void>();

  const waiting = () => [...fields.values()].filter((field) => field.isStuck).length;
  const tell = () => listeners.forEach((listener) => listener(waiting()));

  const attempt = async (name: string, field: Field): Promise<void> => {
    const { send, waiters } = field;
    if (field.sending || !send) return;
    field.sending = true;
    field.send = null;
    field.waiters = [];
    try {
      const result = await send();
      field.isStuck = field.send !== null && field.isStuck;
      waiters.forEach(({ resolve }) => resolve(result));
    } catch (error) {
      if (isConnectionFailure(error)) {
        // A newer text of the same field takes the place of this one, and answers for it too.
        field.send ??= send;
        field.waiters = [...waiters, ...field.waiters];
        field.isStuck = true;
        field.sending = false;
        tell();
        return;
      }
      waiters.forEach(({ reject }) => reject(error));
    }
    field.sending = false;
    if (field.send) {
      await attempt(name, field);
      return;
    }
    fields.delete(name);
    tell();
  };

  return {
    /**
     * Saves a text now, or when the connection returns. The newest text of a field wins.
     * Only for what can be saved twice with the same result.
     */
    save<T>(name: string, send: () => Promise<T>): Promise<T> {
      const field = fields.get(name) ?? { send: null, waiters: [], sending: false, isStuck: false };
      // Last in the order, because it is the last thing the person wrote.
      fields.delete(name);
      fields.set(name, field);
      field.send = send;
      const saved = new Promise<T>((resolve, reject) => field.waiters.push({ resolve: resolve as Waiter['resolve'], reject }));
      void attempt(name, field);
      return saved;
    },
    /** Tries again everything that waits, in the order it was written. */
    retry(): void {
      fields.forEach((field, name) => void attempt(name, field));
    },
    waiting,
    onWaiting(listener: (waiting: number) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const pendingSaves = createPendingSaves();
export const saveText = pendingSaves.save;
