import type { Bridge } from './api';

/** How the page is with its server. "not-allowed" means that this device is not paired, or that it was removed. */
export type ConnectionState = 'connecting' | 'connected' | 'lost' | 'not-allowed';

export type Connection = Bridge & {
  state(): ConnectionState;
  onState(listener: (state: ConnectionState) => void): () => void;
};
