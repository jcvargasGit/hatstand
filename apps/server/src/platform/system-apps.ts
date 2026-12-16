// Opens things on the computer of the server, and keeps it awake, with the commands of the system.
import { spawn, type ChildProcess } from 'node:child_process';
import type { SleepBlocker } from '../core/stay-awake';
import { HatstandError } from '../core/errors';
import { findExecutable, type ShellTools } from '../core/shell';
import type { DesktopPort } from '../services/desktop-actions';

const OPENS_WITHIN_MS = 10_000;

/** Why this computer cannot show a window, or null when it can. */
export function whyNoDesktop(env: NodeJS.ProcessEnv = process.env, platform = process.platform): string | null {
  if (platform === 'linux') return env.DISPLAY || env.WAYLAND_DISPLAY ? null : 'The computer of the server has no desktop session, so it cannot open a window.';
  return env.SSH_CONNECTION ? 'The server was started through SSH, so it cannot open a window on that computer.' : null;
}

export function systemDesktop({ path }: ShellTools, env: NodeJS.ProcessEnv = process.env): DesktopPort {
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open';
  const open = (target: string) =>
    new Promise<void>((resolve, reject) => {
      const executable = findExecutable(command, path);
      if (!executable) return reject(new HatstandError('REFUSED', `The computer of the server has no ${command}, so nothing can be opened.`));
      const child = spawn(executable, [target], { stdio: 'ignore', env: { ...env, PATH: path } });
      // Some versions of xdg-open stay until the app closes. By then it has opened.
      const timer = setTimeout(resolve, OPENS_WITHIN_MS);
      child.on('error', reject);
      child.on('exit', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new HatstandError('REFUSED', `The computer of the server could not open ${target}.`));
      });
    });
  return {
    unavailable: () => whyNoDesktop(env),
    pick: async () => {
      throw new HatstandError('NEEDS_INTERFACE', 'A server has no dialogs. Choose the folder or the file on the page.');
    },
    openPath: open,
    openLink: open,
  };
}

/** The command that keeps this computer awake until a process ends. It ends with that process, also when it is killed. */
function awakeCommand(path: string, pid: number): [string, string[]] | null {
  if (process.platform === 'darwin') {
    const caffeinate = findExecutable('caffeinate', path) ?? findExecutable('caffeinate', '/usr/bin');
    return caffeinate ? [caffeinate, ['-di', '-w', String(pid)]] : null;
  }
  const inhibit = findExecutable('systemd-inhibit', path);
  return inhibit ? [inhibit, ['--what=idle:sleep', '--who=Hatstand', '--why=An agent is working', '--mode=block', 'tail', `--pid=${pid}`, '-f', '/dev/null']] : null;
}

export function systemSleepBlocker({ path }: ShellTools, pid = process.pid): SleepBlocker & { processes(): ChildProcess[] } {
  const running = new Map<number, ChildProcess>();
  let last = 0;
  return {
    start: () => {
      const command = awakeCommand(path, pid);
      if (!command) return null;
      // A group of its own, so stopping it also stops what it runs.
      const child = spawn(command[0], command[1], { stdio: 'ignore', detached: true, env: { PATH: path, DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS, XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR } });
      child.on('error', () => {});
      child.unref();
      last += 1;
      running.set(last, child);
      return last;
    },
    stop: (id) => {
      const pidOfGroup = running.get(id)?.pid;
      running.delete(id);
      if (pidOfGroup === undefined) return;
      try {
        process.kill(-pidOfGroup, 'SIGTERM');
      } catch {
        // It already ended.
      }
    },
    processes: () => [...running.values()],
  };
}
