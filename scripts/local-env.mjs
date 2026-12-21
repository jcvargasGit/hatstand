// The settings that a person keeps in .env.local, so every command of the server uses the same ones.
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/**
 * The environment with the settings of the file. What the terminal says wins.
 * A terminal that chooses its own folder gets nothing from the file, so a throwaway folder never starts with the settings of the real one.
 */
export function withLocalEnv(env, defaultFile) {
  if (env.HATSTAND_HOME !== undefined) return env;
  const file = env.HATSTAND_ENV_FILE || defaultFile;
  if (!existsSync(file)) {
    if (env.HATSTAND_ENV_FILE) throw new Error(`HATSTAND_ENV_FILE is ${file}, which does not exist.`);
    return env;
  }
  const settings = Object.entries(parseEnv(readFileSync(file, 'utf8'))).filter(([name]) => name.startsWith('HATSTAND_'));
  return { ...Object.fromEntries(settings), ...env };
}
