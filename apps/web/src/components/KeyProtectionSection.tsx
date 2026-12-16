import { KeyRound } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { KeyProtection, KeyProtectionStatus } from '@hatstand/contract/api';
import { useAction } from '../hooks/useAction';
import { api } from '../lib/api';

const CHOICES: { protection: KeyProtection; label: string; hint: string }[] = [
  { protection: 'keychain', label: 'The keychain of the computer', hint: 'Nothing to write. The keys open when the server starts.' },
  { protection: 'passphrase', label: 'A passphrase', hint: 'You write it each time the server starts. Without it, nobody can open the keys.' },
  { protection: 'key-file', label: 'A key file', hint: 'For a computer with no screen. Start the server with HATSTAND_KEY_FILE.' },
];

function stateText({ protection, open, reason }: KeyProtectionStatus): string {
  if (!protection) return 'No key is saved yet. With the first one, Hatstand uses a key file or the keychain if there is one.';
  return open ? 'The keys are open.' : (reason ?? 'The keys are closed.');
}

/** What opens the keys of the clients on the computer of the server. */
export function KeyProtectionSection() {
  const [status, setStatus] = useState<KeyProtectionStatus | null>(null);
  const [chosen, setChosen] = useState<KeyProtection | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [repeated, setRepeated] = useState('');
  const { error, busy, run } = useAction();

  const load = useCallback(async () => setStatus(await api.keyProtection()), []);
  useEffect(() => {
    void run(load);
    return window.hatstand.on('state-changed', () => void load().catch(() => undefined));
  }, [load, run]);

  if (!status) return error ? <p className="error">{error}</p> : null;
  const selected = chosen ?? status.protection;
  const isClosed = status.protection !== null && !status.open;
  const needsText = selected === 'passphrase' && (chosen !== null || isClosed);

  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (isClosed) await api.unlockKeys(passphrase);
      else if (selected) {
        if (selected === 'passphrase' && passphrase !== repeated) throw new Error('The two passphrases are not the same.');
        await api.chooseKeyProtection(selected, selected === 'passphrase' ? passphrase : undefined);
      }
      setChosen(null);
      setPassphrase('');
      setRepeated('');
      await load();
    });
  };

  return (
    <section className="settings-section stacked" aria-labelledby="settings-keys">
      <h2 id="settings-keys">
        <KeyRound size={17} />
        Key protection
      </h2>
      <p className="hint" role="status">{stateText(status)}</p>
      <form className="key-protection" onSubmit={save}>
        {!isClosed && (
          <fieldset className="source-choice">
            <legend>What opens the keys of your clients</legend>
            {CHOICES.map(({ protection, label, hint }) => (
              <label key={protection}>
                <input type="radio" name="protection" checked={selected === protection} disabled={busy || (protection === 'keychain' && !status.canUseKeychain)} onChange={() => setChosen(protection)} />
                <span>
                  {label}
                  <small>{protection === 'keychain' && !status.canUseKeychain ? 'This computer has no keychain that Hatstand can use.' : hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {needsText && (
          <label>
            Passphrase
            <input type="password" autoComplete={isClosed ? 'current-password' : 'new-password'} value={passphrase} onChange={(event) => setPassphrase(event.target.value)} />
          </label>
        )}
        {needsText && !isClosed && (
          <label>
            Write it again
            <input type="password" autoComplete="new-password" value={repeated} onChange={(event) => setRepeated(event.target.value)} />
          </label>
        )}
        {(chosen !== null || (isClosed && needsText)) && (
          <button type="submit" disabled={busy || (needsText && !passphrase)}>
            {isClosed ? 'Open the keys' : 'Protect the keys this way'}
          </button>
        )}
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
