import { useCallback, useEffect, useState } from 'react';
import type { DeviceInfo, PairingInvite } from '@hatstand/contract/api';
import { api } from '../lib/api';
import { useAction } from './useAction';

const LOOK_EVERY_MS = 2000;

export function useDevices() {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [invite, setInvite] = useState<PairingInvite | null>(null);
  const { error, busy, run } = useAction();

  const load = useCallback(async () => setDevices(await api.listDevices()), []);
  useEffect(() => {
    void run(load);
    return window.hatstand.on('state-changed', () => void load().catch(() => undefined));
  }, [load, run]);

  // A code works once, so it goes away when the new device appears or its time ends.
  useEffect(() => {
    if (!invite) return;
    const before = new Set(devices.map(({ id }) => id));
    const timer = setInterval(() => {
      if (Date.now() > Date.parse(invite.expiresAt)) setInvite(null);
      void api.listDevices().then(
        (now) => {
          if (now.every(({ id }) => before.has(id))) return;
          setInvite(null);
          setDevices(now);
        },
        () => undefined,
      );
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [invite, devices]);

  return {
    devices,
    invite,
    error,
    busy,
    add: () => void run(async () => setInvite(await api.createPairingCode())),
    remove: (deviceId: string) =>
      void run(async () => {
        await api.removeDevice(deviceId);
        await load();
      }),
  };
}
