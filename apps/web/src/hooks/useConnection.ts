import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ConnectionState } from '@hatstand/contract/connection';
import type { ServerConnection } from '../lib/connection/client';
import { pendingSaves } from '../lib/connection/pending-saves';

export function useConnection(connection: ServerConnection): { state: ConnectionState; hasNewVersion: boolean; unsaved: number } {
  const state = useSyncExternalStore(connection.onState, connection.state);
  const unsaved = useSyncExternalStore(pendingSaves.onWaiting, pendingSaves.waiting);
  const [hasNewVersion, setHasNewVersion] = useState(false);
  useEffect(() => connection.onNewVersion(() => setHasNewVersion(true)), [connection]);
  return { state, hasNewVersion, unsaved };
}
