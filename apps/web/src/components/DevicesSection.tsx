import { MonitorSmartphone, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DeviceInfo } from '@hatstand/contract/api';
import { useDevices } from '../hooks/useDevices';

const day = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function DeviceRow({ device, busy, onRemove }: { device: DeviceInfo; busy: boolean; onRemove: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="settings-client-row">
      <span className="device-name">
        {device.name}
        {device.current && <span className="repo-chip">This device</span>}
        <small>{device.current ? 'In use now' : `Last used ${day(device.lastUsedAt)}`}</small>
      </span>
      {confirming ? (
        <>
          <span className="hint">{device.current ? 'This page will need a new code to come back.' : 'It loses its access at once.'}</span>
          <button className="danger" disabled={busy} onClick={onRemove}>
            Remove device
          </button>
          <button className="quiet" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </>
      ) : (
        <button className="quiet" aria-label={`Remove ${device.name}`} onClick={() => setConfirming(true)}>
          <Trash2 size={15} />
          Remove
        </button>
      )}
    </li>
  );
}

/** The browsers that can use this server, each one with its own access. */
export function DevicesSection() {
  const { devices, invite, error, busy, add, remove } = useDevices();
  return (
    <section className="settings-group" aria-labelledby="settings-devices">
      <h2 id="settings-devices">
        <MonitorSmartphone size={17} /> Devices
      </h2>
      <p className="hint">A device here can do everything you can. Remove the ones you do not use.</p>
      <ul className="settings-clients">
        {devices.map((device) => (
          <DeviceRow key={device.id} device={device} busy={busy} onRemove={() => remove(device.id)} />
        ))}
      </ul>
      {invite ? (
        <div className="device-invite" role="status">
          <p>Open this link in the new device, or write the code on its page. It works once, for 5 minutes.</p>
          <p>
            <code>{invite.link}</code>
          </p>
          <p>
            Code: <strong>{invite.code}</strong>
          </p>
        </div>
      ) : (
        <button className="quiet" disabled={busy} onClick={add}>
          <Plus size={15} />
          Add a device
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
