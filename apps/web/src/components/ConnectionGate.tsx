import type { ReactNode } from 'react';
import { useConnection } from '../hooks/useConnection';
import type { ServerConnection } from '../lib/connection/client';
import { PairPage } from './PairPage';
import { UnlockKeysDialog } from './UnlockKeysDialog';

type ConnectionGateProps = { connection: ServerConnection; children: ReactNode };

/** Shows the screens when there is a server, and says what happens when there is not. A lost connection leaves the screens where they are. */
export function ConnectionGate({ connection, children }: ConnectionGateProps) {
  const { state, hasNewVersion, unsaved } = useConnection(connection);

  if (state === 'connecting') return <main className="loading">Connecting to Hatstand</main>;
  if (state === 'not-allowed') return <PairPage onPaired={connection.tryNow} />;
  return (
    <div className="connected">
      {state === 'lost' && (
        <p className="connection-line" role="status">
          Connection lost. Trying again.
          {unsaved > 0 && ' What you wrote is kept on this page, and is saved when the connection returns.'}
        </p>
      )}
      {state === 'connected' && hasNewVersion && (
        <p className="connection-line" role="status">
          Hatstand has a new version.{' '}
          <button className="link-button" onClick={() => window.location.reload()}>
            Reload the page
          </button>
        </p>
      )}
      {children}
      <UnlockKeysDialog />
    </div>
  );
}
