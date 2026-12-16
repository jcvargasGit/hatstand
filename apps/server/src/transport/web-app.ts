// The files of the web app. They are read once, so an address can never reach another file of the computer.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';

export type WebFile = { content: Buffer | string; headers: Record<string, string> };
export type WebApp = { version: string; find(path: string): WebFile | null };

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export const PAGE_POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'none'",
].join('; ');

const NOT_BUILT = '<!doctype html><title>Hatstand</title><p>The web app is not built yet. Start the server with <code>pnpm server:start</code>, which builds it.</p>\n';

const filesIn = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(join(folder, entry.name)) : [join(folder, entry.name)]));

export function loadWebApp(root: string): WebApp {
  const page = (content: Buffer | string): WebFile => ({ content, headers: { 'Content-Type': TYPES['.html'] ?? '', 'Cache-Control': 'no-store', 'Content-Security-Policy': PAGE_POLICY } });
  const index = join(root, 'index.html');
  if (!existsSync(index)) return { version: 'no-web-app', find: (path) => (extname(path) ? null : page(NOT_BUILT)) };

  const files = new Map(
    filesIn(root)
      .filter((file) => file !== index)
      .map((file): [string, WebFile] => [
        `/${relative(root, file).split(sep).join('/')}`,
        { content: readFileSync(file), headers: { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' } },
      ]),
  );
  const html = readFileSync(index);
  const home = page(html);
  return {
    // The page names its files by their content, so this changes with every build that changes something.
    version: createHash('sha256').update(html).digest('hex').slice(0, 7),
    // Every page of the web app is the same file, which reads its own address. A file that is missing is an error.
    find: (path) => files.get(path) ?? (extname(path) ? null : home),
  };
}
