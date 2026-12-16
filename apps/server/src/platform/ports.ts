// What Electron did for Hatstand, done by the server.
import type { HatstandPorts } from '../container';
import type { ShellTools } from '../core/shell';
import { systemDesktop, systemSleepBlocker } from './system-apps';

export function serverPorts(tools: ShellTools): Pick<HatstandPorts, 'tools' | 'trash' | 'fetch' | 'sleepBlocker' | 'windows' | 'desktop' | 'installedApp'> {
  return {
    tools,
    trash: async (path) => {
      const { default: trash } = await import('trash');
      await trash(path, { glob: false });
    },
    fetch,
    sleepBlocker: systemSleepBlocker(tools),
    // The page opens a tab, and the server only keeps what is written in it.
    windows: { open: () => {}, close: () => {} },
    desktop: systemDesktop(tools),
    // The server has no app to update, so there is nothing to read or to run.
    installedApp: { platform: process.platform, isPackaged: true, appRoot: '' },
  };
}
