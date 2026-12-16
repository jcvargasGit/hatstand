import { useCallback, useEffect, useState } from 'react';
import type { DeviceInfo, PairingInvite } from '@hatstand/contract/api';
import { api } from '../lib/api';
import { useAction } from './useAction';

const LOOK_EVERY_MS = 2000;

/** A code, and the devices there were when it was made. */
type Invite = PairingInvite & { before: Set<string> };

export function useDevices() {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [invite, setInvite] = useState<Invite | null>(null);
  const { error, busy, run } = useAction();

  const load = useCallback(async () => setDevices(await api.listDevices()), []);
  useEffect(() => {
    void run(load);
    return window.hatstand.on('state-changed', () => void load().catch(() => undefined));
  }, [load, run]);

  // A code works once, so it goes away when the new device appears or its time ends.
  useEffect(() => {
    if (!invite) return;
    const timer = setInterval(() => {
      if (Date.now() > Date.parse(invite.expiresAt)) setInvite(null);
      void api.listDevices().then(
        (now) => {
          if (now.every(({ id }) => invite.before.has(id))) return;
          setInvite(null);
          setDevices(now);
        },
        () => undefined,
      );
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [invite]);

  return {
    devices,
    invite,
    error,
    busy,
    add: () =>
      void run(async () => {
        const before = new Set((await api.listDevices()).map(({ id }) => id));
        setInvite({ ...(await api.createPairingCode()), before });
      }),
    remove: (deviceId: string) =>
      void run(async () => {
        await api.removeDevice(deviceId);
        await load();
      }),
  };
}
