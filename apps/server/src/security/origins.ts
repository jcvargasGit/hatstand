import { isLocalOrigin } from '../config';

export type Origins = {
  allowsOrigin(origin: string | undefined): boolean;
  allowsHost(host: string | undefined): boolean;
  isLocal(origin: string | undefined): boolean;
  /** The address Hatstand prints and opens. */
  main: string;
};

/** The addresses the page can be opened at. They are compared whole: protocol, name and port. */
export function createOrigins(port: number, added: string[]): Origins {
  const main = `http://127.0.0.1:${port}`;
  const origins = new Set([main, `http://localhost:${port}`, ...added]);
  // The parser of an address drops the port when it is the usual one, as a browser does in Host.
  const hosts = new Set([...origins].map((origin) => new URL(origin).host));
  return {
    allowsOrigin: (origin) => origin !== undefined && origins.has(origin),
    allowsHost: (host) => host !== undefined && hosts.has(host.toLowerCase()),
    isLocal: (origin) => origin !== undefined && origins.has(origin) && isLocalOrigin(origin),
    main,
  };
}
