import { AsyncLocalStorage } from 'node:async_hooks';

/** Who made a call. It travels with the call, so the services do not receive it as an argument. */
export type Caller = {
  deviceId: string;
  /** Only a WebSocket has one. A call over HTTP receives no events. */
  connectionId?: string;
  /** The page was opened at an address of this computer. It decides what a screen hides, and never gives a permission. */
  local: boolean;
  /** The method that was called. */
  method?: string;
};

const storage = new AsyncLocalStorage<Caller>();

export const runAs = <T>(caller: Caller, work: () => T): T => storage.run(caller, work);
export const currentCaller = (): Caller | undefined => storage.getStore();
