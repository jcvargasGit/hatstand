// What Hatstand needs from the computer it runs on.
import type { HatstandPorts } from '../container';
import type { ShellTools } from '../core/shell';
import { systemDesktop, systemSleepBlocker } from './system-apps';

export function serverPorts(tools: ShellTools): Pick<HatstandPorts, 'tools' | 'trash' | 'fetch' | 'sleepBlocker' | 'desktop' | 'installedApp'> {
  return {
    tools,
    trash: async (path) => {
      const { default: trash } = await import('trash');
      await trash(path, { glob: false });
    },
    fetch,
    sleepBlocker: systemSleepBlocker(tools),
    desktop: systemDesktop(tools),
    // The server has no app to update, so there is nothing to read or to run.
    installedApp: { platform: process.platform, isPackaged: true, appRoot: '' },
  };
}
