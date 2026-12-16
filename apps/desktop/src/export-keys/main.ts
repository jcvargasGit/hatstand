// Runs in Electron with no window, because only Electron can open what its safe storage sealed.
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { app, safeStorage } from 'electron';
import { moveKeys } from './move-keys';

// The keychain keeps the key under the name of the app that sealed it.
app.setName('hatstand');
if (process.platform === 'darwin') app.setActivationPolicy('accessory');

const home = resolve(process.env.HATSTAND_HOME ?? join(homedir(), '.hatstand'));

app
  .whenReady()
  .then(() => moveKeys({ home, decrypt: (sealed) => safeStorage.decryptString(sealed), say: (line) => console.log(line) }))
  .then(
    (failed) => app.exit(failed > 0 ? 1 : 0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      app.exit(1);
    },
  );
