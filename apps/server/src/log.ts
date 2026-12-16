import type { LogLine } from './transport/dispatch';

export type Log = {
  info(text: string): void;
  call(line: LogLine): void;
  /** A mistake of the server. The number is what the person saw on the screen. */
  bug(incident: string, error: unknown): void;
};

export const createLog = (write: (line: string) => void, now: () => Date = () => new Date()): Log => {
  const line = (text: string) => write(`${now().toISOString()} ${text}`);
  return {
    info: line,
    call: ({ method, outcome, ms }) => line(`${method} ${outcome} ${ms}ms`),
    bug: (incident, error) => line(`bug ${incident} ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`),
  };
};
