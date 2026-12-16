import type { HatstandEvents } from '@hatstand/contract/api';
import type { DataPaths } from '../core/paths';
import type { SecretStore } from '../core/secrets';
import type { ShellTools } from '../core/shell';
import type { Store } from '../core/store';

/** Tells every window about a change. The composition root sends it through Electron; a test can record it. */
export type Emit = <E extends keyof HatstandEvents>(event: E, payload: HatstandEvents[E]) => void;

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
};
