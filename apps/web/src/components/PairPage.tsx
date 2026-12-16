import { useState, type FormEvent } from 'react';
import { useAction } from '../hooks/useAction';
import { pairDevice, suggestedDeviceName } from '../lib/connection/device';

function codeInAddress(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return '';
  }
}

/** The first page of a device the server does not know. The link of "pnpm server:pair" brings the code in its address. */
export function PairPage({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState(codeInAddress);
  const [name, setName] = useState(() => suggestedDeviceName(navigator.userAgent));
  const { error, busy, run } = useAction();

  const pair = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await pairDevice(code, name);
      onPaired();
    });
  };

  return (
    <main className="pair-page">
      <form onSubmit={pair}>
        <h1>Pair this device</h1>
        <p className="hint">
          Hatstand opens only on devices you add. Run <code>pnpm server:pair</code> on the computer of the server, and write its code here. Each code works once, for 5 minutes.
        </p>
        <label>
          Code
          <input value={code} autoFocus={!code} autoComplete="off" spellCheck={false} placeholder="XXXXX-XXXXX" onChange={(event) => setCode(event.target.value)} />
        </label>
        <label>
          Name of this device
          <input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit" disabled={busy || !code.trim() || !name.trim()}>
          Pair this device
        </button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}
