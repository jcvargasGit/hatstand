// What Electron did for Hatstand, done by the server.
import type { HatstandPorts } from '../container';
import { HatstandError } from '../core/errors';

const notYet = (): never => {
  throw new HatstandError('NOT_MIGRATED', 'The server cannot do this yet.');
};

const needsInterface = (): never => {
  throw new HatstandError('NEEDS_INTERFACE', 'A server has no dialogs. Choose the folder or the file on the page.');
};

export function serverPorts(): Pick<HatstandPorts, 'cipher' | 'trash' | 'fetch' | 'sleepBlocker' | 'windows' | 'desktop' | 'installedApp'> {
  return {
    cipher: { encrypt: notYet, decrypt: notYet },
    trash: async (path) => {
      const { default: trash } = await import('trash');
      await trash(path, { glob: false });
    },
    fetch,
    sleepBlocker: { start: () => 0, stop: () => {} },
    windows: { open: () => {}, close: () => {} },
    desktop: { pick: async () => needsInterface(), openPath: async () => notYet(), openLink: async () => notYet() },
    // The server has no app to update, so there is nothing to read or to run.
    installedApp: { platform: process.platform, isPackaged: true, appRoot: '' },
  };
}
