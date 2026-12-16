import type { Bridge, HatstandApi } from '@hatstand/contract/api';
import { methods } from '@hatstand/contract/methods/index';
import { CallFailed } from './connection/call-failed';
import { unlockRequest } from './unlock-keys';

declare global {
  interface Window {
    hatstand: Bridge;
  }
}

const isLocked = (error: unknown) => error instanceof CallFailed && error.code === 'KEYS_LOCKED';

/** What the person did waits for their passphrase and is done then. What a page reads by itself never asks for it. */
async function invoke(method: keyof HatstandApi, args: never[]): Promise<unknown> {
  const call = () => window.hatstand.invoke(method, ...(args as [never]));
  try {
    return await call();
  } catch (error) {
    if (!isLocked(error) || methods[method].repeat || !(await unlockRequest.ask())) throw error;
    return call();
  }
}

export const api = new Proxy({} as HatstandApi, {
  get(_target, method) {
    return (...args: never[]) => invoke(method as keyof HatstandApi, args);
  },
});

export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method 'hatstand': (Error: )?/, '');
}
