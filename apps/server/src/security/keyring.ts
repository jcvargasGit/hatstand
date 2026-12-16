// Keeps the key that opens the keys of every client, and what protects it: the keychain, a passphrase or a key file.
import { randomBytes, hkdfSync, scrypt } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { z } from 'zod';
import type { KeyProtection, KeyProtectionStatus } from '@hatstand/contract/api';
import { HatstandError } from '../core/errors';
import { KEY_BYTES, seal, unseal } from '../core/sealing';
import { writePrivateFile } from '../core/store';
import { keychainWorks, type Keychain } from '../platform/keychain';

const PURPOSE = 'hatstand data key';
const SCRYPT = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const SHORTEST_PASSPHRASE = 12;
const FREE_TRIES = 5;
const FIRST_WAIT_MS = 10_000;
const LONGEST_WAIT_MS = 5 * 60 * 1000;
const SHORTEST_KEY_FILE = 32;

const keyFileSchema = z.object({
  version: z.literal(1),
  protection: z.enum(['keychain', 'passphrase', 'key-file']),
  sealed: z.string().min(1),
  salt: z.string().optional(),
});
type KeyRecord = z.infer<typeof keyFileSchema>;

export type KeyringOptions = {
  /** Where the sealed key is kept. */
  file: string;
  keychain: Keychain;
  /** The place where the keychain is tried, so a try never touches what is saved. */
  keychainTrial: Keychain;
  keyFile: string | null;
  /** Whether some client already has sealed keys. A new key would leave them closed for ever. */
  hasSealedKeys(): boolean;
  now?: () => number;
};

const locked = (reason: string) => new HatstandError('KEYS_LOCKED', reason);
const WRITE_PASSPHRASE = 'The keys are closed. Write your passphrase to open them.';
const CHOOSE_PASSPHRASE = 'This computer has no keychain that Hatstand can use. Choose a passphrase to protect the keys.';

const keyFromPassphrase = (passphrase: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(passphrase.normalize('NFKC'), salt, KEY_BYTES, SCRYPT, (error, key) => (error ? reject(error) : resolve(key))));

/** Reads the key file of the person. Throws with the reason when it is not safe to use. */
export function readKeyFile(path: string): Buffer {
  if (!existsSync(path)) throw new Error(`HATSTAND_KEY_FILE is ${path}, and there is no file there. Make one with: (umask 077; openssl rand -base64 32 > ${path})`);
  const { mode, uid } = statSync(path);
  if (uid !== process.getuid?.()) throw new Error(`The key file ${path} belongs to another user.`);
  if ((mode & 0o077) !== 0) throw new Error(`Other users can read the key file ${path}. Fix it with: chmod 600 ${path}`);
  const content = readFileSync(path, 'utf8').trim();
  if (content.length < SHORTEST_KEY_FILE) throw new Error(`The key file ${path} is too short. It needs ${SHORTEST_KEY_FILE} characters or more, made at random.`);
  return Buffer.from(hkdfSync('sha256', content, '', 'hatstand key file', KEY_BYTES));
}

export class Keyring {
  private dataKey: Buffer | null = null;
  private reason: string | undefined;
  private wrongTries = 0;
  private waitUntil = 0;
  private working: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;
  private openedListeners: (() => void)[] = [];

  constructor(private readonly options: KeyringOptions) {
    this.now = options.now ?? Date.now;
  }

  onOpen(listener: () => void): void {
    this.openedListeners = [...this.openedListeners, listener];
  }

  /** Opens the keys when nobody has to write anything. A problem leaves them closed, and the rest of Hatstand works. */
  async start(): Promise<void> {
    if (this.options.keyFile) readKeyFile(this.options.keyFile);
    try {
      const record = this.record();
      if (!record) return;
      if (record.protection === 'passphrase') this.reason = WRITE_PASSPHRASE;
      else this.open(this.unwrap(record, await this.wrappingKey(record.protection)));
    } catch (error) {
      this.reason = error instanceof Error ? error.message : 'The keys could not be opened.';
    }
  }

  isOpen(): boolean {
    return this.dataKey !== null;
  }

  /** The key that opens the keys of every client. */
  key(): Buffer {
    if (!this.dataKey) throw locked(this.reason ?? (this.hasRecord() ? WRITE_PASSPHRASE : CHOOSE_PASSPHRASE));
    return this.dataKey;
  }

  async status(): Promise<KeyProtectionStatus> {
    const record = this.safeRecord();
    const canUseKeychain = record?.protection === 'keychain' || (!this.options.keyFile && (await keychainWorks(this.options.keychainTrial)));
    return { protection: record?.protection ?? null, open: this.isOpen(), canUseKeychain, ...(this.reason ? { reason: this.reason } : {}) };
  }

  /** Makes the key the first time one is needed: with the key file, then the keychain. With neither, the person chooses a passphrase. */
  prepare(): Promise<void> {
    return this.oneAtATime(async () => {
      if (this.dataKey || this.hasRecord()) return;
      if (this.options.keyFile) return this.protectWith('key-file');
      if (await keychainWorks(this.options.keychainTrial)) return this.protectWith('keychain');
      throw locked(CHOOSE_PASSPHRASE);
    });
  }

  unlock(passphrase: string): Promise<void> {
    return this.oneAtATime(async () => {
      if (this.dataKey) return;
      const record = this.record();
      if (record?.protection !== 'passphrase' || !record.salt) throw new HatstandError('REFUSED', 'The keys are not protected with a passphrase.');
      const seconds = Math.ceil((this.waitUntil - this.now()) / 1000);
      if (seconds > 0) throw new HatstandError('REFUSED', `Too many wrong passphrases. Try again in ${seconds} seconds.`);
      const wrapping = await keyFromPassphrase(passphrase, Buffer.from(record.salt, 'base64'));
      let opened: Buffer;
      try {
        opened = this.unwrap(record, wrapping);
      } catch {
        this.wrongTries += 1;
        const extra = this.wrongTries - FREE_TRIES;
        if (extra >= 0) this.waitUntil = this.now() + Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** extra);
        throw new HatstandError('REFUSED', 'That is not the passphrase.');
      }
      this.wrongTries = 0;
      this.open(opened);
    });
  }

  /** Protects the same key in another way, so the keys of the clients do not change. */
  choose(protection: KeyProtection, passphrase?: string): Promise<void> {
    return this.oneAtATime(async () => {
      if (!this.dataKey && this.hasRecord()) this.key();
      const before = this.safeRecord()?.protection;
      if (protection === 'keychain' && !(await keychainWorks(this.options.keychainTrial))) throw new HatstandError('REFUSED', 'This computer has no keychain that Hatstand can use.');
      await this.protectWith(protection, passphrase);
      if (before === 'keychain' && protection !== 'keychain') await this.options.keychain.remove().catch(() => undefined);
    });
  }

  private async protectWith(protection: KeyProtection, passphrase?: string): Promise<void> {
    if (!this.dataKey && this.options.hasSealedKeys()) throw locked(`The file that opens the keys is missing: ${this.options.file}. Bring it back from a copy.`);
    const dataKey = this.dataKey ?? randomBytes(KEY_BYTES);
    const salt = protection === 'passphrase' ? randomBytes(16) : undefined;
    const wrapping = protection === 'passphrase' && salt ? await this.newPassphraseKey(passphrase, salt) : await this.wrappingKey(protection, true);
    const record: KeyRecord = { version: 1, protection, sealed: seal(wrapping, dataKey, PURPOSE).toString('base64'), ...(salt ? { salt: salt.toString('base64') } : {}) };
    writePrivateFile(this.options.file, `${JSON.stringify(record, null, 2)}\n`);
    this.open(dataKey);
  }

  private async newPassphraseKey(passphrase: string | undefined, salt: Buffer): Promise<Buffer> {
    if ((passphrase ?? '').length < SHORTEST_PASSPHRASE) throw new HatstandError('REFUSED', `Write a passphrase of ${SHORTEST_PASSPHRASE} characters or more.`);
    return keyFromPassphrase(passphrase ?? '', salt);
  }

  private async wrappingKey(protection: KeyProtection, isNew = false): Promise<Buffer> {
    if (protection === 'key-file') {
      if (!this.options.keyFile) throw new HatstandError(isNew ? 'REFUSED' : 'KEYS_LOCKED', 'The keys need a key file. Start the server with HATSTAND_KEY_FILE.');
      return readKeyFile(this.options.keyFile);
    }
    const saved = await this.options.keychain.read();
    if (saved) return Buffer.from(saved, 'base64');
    if (!isNew) throw locked('The keychain of this computer no longer has the key of Hatstand.');
    const made = randomBytes(KEY_BYTES);
    await this.options.keychain.save(made.toString('base64'));
    return made;
  }

  private unwrap(record: KeyRecord, wrapping: Buffer): Buffer {
    try {
      return unseal(wrapping, Buffer.from(record.sealed, 'base64'), PURPOSE);
    } catch {
      throw locked(record.protection === 'key-file' ? 'This key file does not open the keys. Use the one they were saved with.' : 'What the keychain has does not open the keys.');
    }
  }

  private open(dataKey: Buffer): void {
    const wasOpen = this.isOpen();
    this.dataKey = dataKey;
    this.reason = undefined;
    if (!wasOpen) for (const listener of this.openedListeners) listener();
  }

  private hasRecord(): boolean {
    return existsSync(this.options.file);
  }

  private record(): KeyRecord | null {
    if (!this.hasRecord()) return null;
    try {
      return keyFileSchema.parse(JSON.parse(readFileSync(this.options.file, 'utf8')));
    } catch {
      throw locked(`The file that opens the keys is damaged: ${this.options.file}. Hatstand left it as it is. Bring it back from a copy.`);
    }
  }

  private safeRecord(): KeyRecord | null {
    try {
      return this.record();
    } catch {
      return null;
    }
  }

  private oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    const result = this.working.then(work, work);
    this.working = result.catch(() => undefined);
    return result;
  }
}
