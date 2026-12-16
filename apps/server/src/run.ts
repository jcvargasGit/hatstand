// Runs the server as a process: it starts, says how to open it, and stops when it is told to.
import { startServer, type RunningServer, type ServerOptions } from './start';

const CLOSE_WITHIN_MS = 10_000;

function stopOnSignals(server: RunningServer): void {
  let stopping = false;
  const stop = () => {
    if (stopping) process.exit(1);
    stopping = true;
    setTimeout(() => process.exit(1), CLOSE_WITHIN_MS).unref();
    void server.close().then(
      () => process.exit(0),
      (error: unknown) => {
        console.error(error);
        process.exit(1);
      },
    );
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

async function run({ options, note }: { options: ServerOptions; note?: string }): Promise<void> {
  const { settings } = options;
  const server = await startServer(options);
  // One mistake outside a call must not stop the agents that are working.
  process.on('uncaughtException', (error) => console.error(`${new Date().toISOString()} bug outside a call`, error));
  process.on('unhandledRejection', (error) => console.error(`${new Date().toISOString()} bug outside a call`, error));
  stopOnSignals(server);
  console.log(`
Hatstand is running at ${server.url}
The data is in ${settings.home}${settings.safeMode ? '\nSafe mode is on: nothing outside that folder is changed. See apps/server/TESTING.md' : ''}
${note ? `\n${note}\n` : ''}
To open it in a browser for the first time, use this link. It works once, for 5 minutes:
  ${server.pairingLink()}
For a new link: pnpm server:pair
`);
}

/** `prepare` reads the settings, and a wrong one stops the start with its reason. */
export async function runServer(prepare: () => { options: ServerOptions; note?: string }): Promise<void> {
  try {
    await run(prepare());
  } catch (error) {
    console.error(`Hatstand could not start: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
