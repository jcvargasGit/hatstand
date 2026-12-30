// The devices that can use the server. Each one has its own token, and only its hash is saved.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { writePrivateFile } from '../core/store';

const deviceSchema = z.object({ id: z.uuid(), name: z.string(), tokenHash: z.string().regex(/^[0-9a-f]{64}$/), createdAt: z.string(), lastUsedAt: z.string(), appWindow: z.boolean().optional() });
const devicesFileSchema = z.object({ devices: z.array(deviceSchema) });
export type Device = z.infer<typeof deviceSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;
export const UNUSED_DEVICE_MS = 30 * DAY_MS;
/** How often the last use of a device is written, so each call does not write a file. */
const NOTE_USE_EVERY_MS = 60_000;

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');
const sameHash = (a: string, b: string) => timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
export const newToken = () => randomBytes(32).toString('base64url');

export class Devices {
  private devices: Device[];

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
  ) {
    this.devices = existsSync(file) ? devicesFileSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).devices : [];
  }

  list(): Omit<Device, 'tokenHash'>[] {
    return this.devices.map(({ tokenHash: _secret, ...device }) => device);
  }

  /** `appWindow` marks the window that "pnpm hatstand" opens. */
  add(name: string, appWindow = false): { token: string; deviceId: string } {
    const token = newToken();
    const at = this.at();
    const device: Device = { id: randomUUID(), name, tokenHash: hashOf(token), createdAt: at, lastUsedAt: at, ...(appWindow ? { appWindow } : {}) };
    this.save([...this.devices, device]);
    return { token, deviceId: device.id };
  }

  /** The device a token belongs to. */
  find(token: string): string | null {
    const hash = hashOf(token);
    const device = this.devices.find((item) => sameHash(item.tokenHash, hash));
    if (!device || this.isUnused(device)) return null;
    this.noteUse(device.id);
    return device.id;
  }

  has(deviceId: string): boolean {
    return this.devices.some((device) => device.id === deviceId);
  }

  noteUse(deviceId: string): void {
    const device = this.devices.find((item) => item.id === deviceId);
    if (!device || this.now() - Date.parse(device.lastUsedAt) < NOTE_USE_EVERY_MS) return;
    this.save(this.devices.map((item) => (item.id === deviceId ? { ...item, lastUsedAt: this.at() } : item)));
  }

  remove(deviceId: string): boolean {
    if (!this.has(deviceId)) return false;
    this.save(this.devices.filter((device) => device.id !== deviceId));
    return true;
  }

  /** Removes the devices not used in 30 days. */
  removeUnused(): void {
    const kept = this.devices.filter((device) => !this.isUnused(device));
    if (kept.length < this.devices.length) this.save(kept);
  }

  private isUnused(device: Device): boolean {
    return this.now() - Date.parse(device.lastUsedAt) > UNUSED_DEVICE_MS;
  }

  private at(): string {
    return new Date(this.now()).toISOString();
  }

  private save(devices: Device[]): void {
    this.devices = devices;
    writePrivateFile(this.file, JSON.stringify({ devices }, null, 2));
  }
}
