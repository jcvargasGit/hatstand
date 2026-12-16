import { existsSync, readFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { keyDetailsFileSchema, type KeyCheck, type KeyDetails, type KeyInfo } from '@hatstand/contract/schemas';
import type { DataPaths } from './paths';
import { writePrivateFile } from './store';

export const secretsSchema = z.record(z.string(), z.string());

/** Where the values of the keys are kept, sealed. */
export type SecretVault = {
  /** Whether the keys of this client can be read now. A client with no keys is always open. */
  isOpen(companyId: string): boolean;
  /** Makes it possible to save the first key. */
  prepare(companyId: string): Promise<void>;
  /** Throws when they cannot be read. It never gives an empty list then, because that would look like a client with no keys. */
  read(companyId: string): Record<string, string>;
  write(companyId: string, values: Record<string, string>): void;
};

type AllDetails = Record<string, KeyDetails>;

/** What a check found, before the store adds when it happened. */
export type KeyCheckOutcome = Pick<KeyCheck, 'result' | 'expiresAt'>;

/**
 * The keys of each client. Their values live sealed in the vault. What Hatstand knows about a key that is not
 * secret (its name, when it was saved, a note, the last check) lives in keys.yaml, and is there while the vault is closed.
 */
export class SecretStore {
  constructor(
    private readonly paths: DataPaths,
    private readonly vault: SecretVault,
    private readonly now: () => Date = () => new Date(),
  ) {}

  read(companyId: string): Record<string, string> {
    return this.vault.read(companyId);
  }

  isOpen(companyId: string): boolean {
    return this.vault.isOpen(companyId);
  }

  prepare(companyId: string): Promise<void> {
    return this.vault.prepare(companyId);
  }

  names(companyId: string): string[] {
    return Object.keys(this.isOpen(companyId) ? this.read(companyId) : this.readDetails(companyId)).sort();
  }

  list(companyId: string): KeyInfo[] {
    const details = this.readDetails(companyId);
    return this.names(companyId).map((name) => ({ ...details[name], name }));
  }

  /** Saves values. A key that is new or changed starts over: it has a new date and no check. */
  merge(companyId: string, values: Record<string, string>): void {
    const before = this.read(companyId);
    const after = { ...before, ...values };
    this.vault.write(companyId, after);
    const changed = Object.keys(values).filter((name) => before[name] !== values[name]);
    if (changed.length === 0) return;
    const details = { ...Object.fromEntries(Object.keys(after).map((name) => [name, {}])), ...this.readDetails(companyId) };
    const savedAt = this.now().toISOString();
    const fresh = Object.fromEntries(changed.map((name) => [name, { ...withoutCheck(details[name]), savedAt }]));
    this.writeDetails(companyId, { ...details, ...fresh });
  }

  remove(companyId: string, name: string): void {
    this.vault.write(companyId, without(this.read(companyId), name));
    const details = this.readDetails(companyId);
    if (name in details) this.writeDetails(companyId, without(details, name));
  }

  /** Remembers what the provider said about a key. Says whether that is news, and writes nothing when it is not. */
  recordCheck(companyId: string, name: string, outcome: KeyCheckOutcome): boolean {
    if (!this.names(companyId).includes(name)) return false;
    const details = this.readDetails(companyId);
    const last = details[name]?.check;
    const isNews = last?.result !== outcome.result || last.expiresAt !== outcome.expiresAt;
    const check: KeyCheck = { at: this.now().toISOString(), result: outcome.result, ...(outcome.expiresAt ? { expiresAt: outcome.expiresAt } : {}) };
    if (isNews) this.writeDetails(companyId, { ...details, [name]: { ...details[name], check } });
    return isNews;
  }

  /** Forgets that a key was rejected, once the provider accepts it again. Says whether there was something to forget. */
  clearRejection(companyId: string, name: string): boolean {
    const details = this.readDetails(companyId);
    if (details[name]?.check?.result !== 'rejected') return false;
    this.writeDetails(companyId, { ...details, [name]: withoutCheck(details[name]) });
    return true;
  }

  setNote(companyId: string, name: string, note: string): void {
    if (!this.names(companyId).includes(name)) throw new Error(`This client has no key called ${name}.`);
    const details = this.readDetails(companyId);
    const { note: _old, ...rest } = details[name] ?? {};
    const text = note.trim();
    this.writeDetails(companyId, { ...details, [name]: text ? { ...rest, note: text } : rest });
  }

  /** A missing or damaged file means Hatstand knows nothing extra about the keys. The keys still work. */
  private readDetails(companyId: string): AllDetails {
    const file = this.paths.keyDetailsFile(companyId);
    if (!existsSync(file)) return {};
    try {
      return keyDetailsFileSchema.parse(parse(readFileSync(file, 'utf8')) ?? {}).keys;
    } catch {
      return {};
    }
  }

  private writeDetails(companyId: string, keys: AllDetails): void {
    writePrivateFile(this.paths.keyDetailsFile(companyId), stringify(keyDetailsFileSchema.parse({ keys })));
  }
}

function without<T>(all: Record<string, T>, name: string): Record<string, T> {
  return Object.fromEntries(Object.entries(all).filter(([key]) => key !== name));
}

function withoutCheck(details: KeyDetails | undefined): KeyDetails {
  const { check: _check, ...rest } = details ?? {};
  return rest;
}
