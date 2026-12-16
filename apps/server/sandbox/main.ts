// Starts the server with everything outside replaced by a stand-in. Add --fresh to start over.
import { readSettings } from '../src/config';
import { runServer } from '../src/run';
import { noKeychain, prepareSandbox, SANDBOX_PORT } from './world';
import { SANDBOX_TOKENS } from './services';

void runServer(() => {
  const root = process.env.HATSTAND_SANDBOX_DIR;
  const world = prepareSandbox({ ...(root ? { root } : {}), fresh: process.argv.includes('--fresh') });
  // Agents and git take the home folder from here, so they never read the settings of the person.
  process.env.HOME = world.userHome;
  const settings = readSettings({ ...process.env, HATSTAND_HOME: world.home, HATSTAND_KEY_FILE: world.keyFile, HATSTAND_PORT: process.env.HATSTAND_PORT || String(SANDBOX_PORT), HATSTAND_REAL_DATA: undefined }, world.userHome);
  return {
    options: { settings, userHome: world.userHome, ports: world.ports, keychain: noKeychain },
    note: `This is the sandbox: GitHub, GitLab, Jira and the agent are made up. Its tokens:\n${Object.entries(SANDBOX_TOKENS).map(([token, what]) => `  ${token.padEnd(18)} ${what}`).join('\n')}`,
  };
});
