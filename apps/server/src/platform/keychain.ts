// The keychain of the system, through its own tools. The value never goes in the arguments, where other programs could see it.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const SERVICE = 'hatstand-server';
const TIMEOUT_MS = 20_000;

export type Keychain = {
  /** What is saved, or null when there is nothing. Throws when the keychain cannot be reached. */
  read(): Promise<string | null>;
  save(value: string): Promise<void>;
  remove(): Promise<void>;
};

type Ran = { code: number | null; stdout: string };

function run(command: string, args: string[], input = ''): Promise<Ran> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'], timeout: TIMEOUT_MS });
    let stdout = '';
    child.stdout.on('data', (data) => (stdout += data));
    child.stdin.on('error', () => {});
    child.on('error', () => reject(new Error(`This computer has no ${command}.`)));
    child.on('close', (code) => resolve({ code, stdout }));
    child.stdin.end(input);
  });
}

const failed = () => new Error('The keychain of this computer did not answer.');
const MAC_NOT_FOUND = 44;

function macKeychain(account: string): Keychain {
  return {
    read: async () => {
      const { code, stdout } = await run('security', ['find-generic-password', '-a', account, '-s', SERVICE, '-w']);
      if (code === MAC_NOT_FOUND) return null;
      if (code !== 0) throw failed();
      return stdout.trim();
    },
    // `-i` reads the command from standard input. What Hatstand saves is base64, so it needs no quotes.
    save: async (value) => {
      const { code } = await run('security', ['-i'], `add-generic-password -U -a ${account} -s ${SERVICE} -w ${value}\n`);
      if (code !== 0) throw failed();
    },
    remove: async () => void (await run('security', ['delete-generic-password', '-a', account, '-s', SERVICE])),
  };
}

function linuxKeychain(account: string): Keychain {
  const item = ['service', SERVICE, 'account', account];
  return {
    read: async () => {
      const { code, stdout } = await run('secret-tool', ['lookup', ...item]);
      return code === 0 && stdout ? stdout.trim() : null;
    },
    save: async (value) => {
      const { code } = await run('secret-tool', ['store', '--label=Hatstand server', ...item], value);
      if (code !== 0) throw failed();
    },
    remove: async () => void (await run('secret-tool', ['clear', ...item])),
  };
}

/** Each data folder has its own place in the keychain, so one never replaces the key of another. */
export function systemKeychain(home: string, use = ''): Keychain {
  const account = createHash('sha256').update(home).digest('hex').slice(0, 24) + use;
  return process.platform === 'darwin' ? macKeychain(account) : linuxKeychain(account);
}

/** A keychain works when it gives back something made up. */
export async function keychainWorks(keychain: Keychain): Promise<boolean> {
  const madeUp = randomBytes(16).toString('base64');
  try {
    await keychain.save(madeUp);
    return (await keychain.read()) === madeUp;
  } catch {
    return false;
  } finally {
    await keychain.remove().catch(() => undefined);
  }
}
