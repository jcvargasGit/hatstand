// The commands of the terminal. They talk to the server that is running, as any other device does.
import { homedir } from 'node:os';
import { readSettings, sandboxHome } from '../config';
import { devicesCommand, pairCommand, tokenCommand } from './devices';
import { findServer } from './running';

const COMMANDS: Record<string, (args: string[]) => Promise<string>> = {
  token: async () => tokenCommand(runningServer()),
  pair: async () => pairCommand(runningServer()),
  devices: async (args) => devicesCommand(runningServer(), args),
};

const runningServer = () => findServer([readSettings(process.env, homedir()).home, sandboxHome()]);

async function main([name = '', ...args]: string[]): Promise<void> {
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) throw new Error(`There is no command "${name}". Use one of: ${Object.keys(COMMANDS).join(', ')}.`);
  console.log(await command(args));
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
