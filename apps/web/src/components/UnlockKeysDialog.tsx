import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import type { KeyProtectionStatus } from '@hatstand/contract/api';
import { useAction } from '../hooks/useAction';
import { api } from '../lib/api';
import { unlockRequest } from '../lib/unlock-keys';

/** Opens by itself when something the person did needs the keys and they are closed. */
export function UnlockKeysDialog() {
  const isAsking = useSyncExternalStore(unlockRequest.subscribe, unlockRequest.isAsking);
  return isAsking ? <UnlockKeysForm /> : null;
}

function UnlockKeysForm() {
  const [status, setStatus] = useState<KeyProtectionStatus | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const { error, busy, run } = useAction();

  useEffect(() => void run(async () => setStatus(await api.keyProtection())), [run]);

  const isNew = status?.protection === null;
  const takesPassphrase = isNew || status?.protection === 'passphrase';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (isNew) await api.chooseKeyProtection('passphrase', passphrase);
      else await api.unlockKeys(passphrase);
      unlockRequest.finish(true);
    });
  };

  return (
    <div className="palette-backdrop">
      <form className="palette unlock-keys" role="dialog" aria-modal="true" aria-labelledby="unlock-keys-title" onSubmit={submit} onKeyDown={(event) => event.key === 'Escape' && unlockRequest.finish(false)}>
        <h2 id="unlock-keys-title">{isNew ? 'Protect the keys' : 'The keys are closed'}</h2>
        <p className="hint">
          {isNew
            ? 'The computer of the server has no keychain that Hatstand can use. Choose a passphrase of 12 characters or more. Without it, nobody can open the keys.'
            : (status?.reason ?? 'Write your passphrase to open them.')}
        </p>
        {takesPassphrase && (
          <label>
            Passphrase
            <input type="password" autoFocus autoComplete={isNew ? 'new-password' : 'current-password'} value={passphrase} onChange={(event) => setPassphrase(event.target.value)} />
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <p className="form-actions">
          {takesPassphrase && (
            <button type="submit" disabled={busy || !passphrase}>
              {isNew ? 'Protect the keys' : 'Open the keys'}
            </button>
          )}
          <button type="button" className="quiet" onClick={() => unlockRequest.finish(false)}>
            {takesPassphrase ? 'Cancel' : 'Close'}
          </button>
        </p>
      </form>
    </div>
  );
}
