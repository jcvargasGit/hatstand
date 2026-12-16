import type { HatstandEvents } from '@hatstand/contract/api';
import type { Lanes } from '../core/lanes';
import type { DataPaths } from '../core/paths';
import type { SecretStore } from '../core/secrets';
import type { ShellTools } from '../core/shell';
import type { Store } from '../core/store';

/** Tells every window about a change. The composition root sends it through Electron; a test can record it. */
export type Emit = <E extends keyof HatstandEvents>(event: E, payload: HatstandEvents[E]) => void;

export type Callers = {
  device(): string | undefined;
  /** The page that calls. A call over HTTP has none. */
  page(): string | undefined;
  isConnected(page: string): boolean;
};
export const ONE_PERSON: Callers = { device: () => undefined, page: () => undefined, isConnected: () => false };

/** A question belongs to a device, so two devices that ask in the same place do not cancel each other. */
export const keyOfCaller = (callers: Callers, key: string): string => {
  const device = callers.device();
  return device ? `${device} ${key}` : key;
};

/**
 * What the services share. Only src/container.ts builds it, so no service imports Electron,
 * and a test builds one from a throwaway Store and fakes.
 */
export type ServiceContext = {
  store: Store;
  paths: DataPaths;
  secrets: Pick<SecretStore, 'read' | 'isOpen' | 'prepare' | 'merge' | 'names' | 'remove' | 'list' | 'recordCheck' | 'clearRejection' | 'setNote'>;
  tools: ShellTools;
  emit: Emit;
  /** The person's home folder, where ~ points, and where git keeps its settings. A test passes a throwaway one. */
  userHome: string;
  /** Reaches GitHub, GitLab, and photo links. A test passes a fake, so it never reaches the network. */
  fetch: typeof fetch;
  /** Moves a folder to the trash of this computer, where the person can get it back. A test passes a fake. */
  trash: (path: string) => Promise<void>;
  /** Whether Hatstand must leave alone everything outside its data folder. */
  safeMode: boolean;
  /** Keeps apart the calls that change the same task or client. */
  lanes: Lanes;
  /** Who is calling. The Electron app has one person and one window of each thing, so there it says nothing. */
  callers: Callers;
};
