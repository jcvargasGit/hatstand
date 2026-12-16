// The suites of the web app: a server with throwaway data, and as many paired browsers as a suite wants.
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freePort, launchBrowser, pairPage, serverProcess } from './server.mjs';

/** The server with its made-up world: an agent, GitHub, GitLab, Jira and an editor that are not real. */
export const SANDBOX = { entry: 'sandbox/main.ts' };

/** Starts everything, runs the suite, and stops everything, also when it fails. */
export async function withHatstand(name, suite, { env = () => ({}), entry = 'src/main.ts', browserArgs = [] } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-browser-')));
  const home = join(root, 'data');
  const userHome = join(root, 'user');
  mkdirSync(userHome, { recursive: true });
  const port = await freePort();
  const server = serverProcess({ home, port, entry, env: { HOME: userHome, HATSTAND_SANDBOX_DIR: root, ...env({ port }) } });
  const { url, call } = server;

  await server.start();
  const browser = await launchBrowser(browserArgs);
  const failures = [];
  /** A page in a browser of its own, already paired. */
  const openPage = async ({ path = '/', base = url, device = 'Test browser', context: options = {} } = {}) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', ({ message }) => failures.push(`page error: ${message}`));
    await pairPage(page, { base, call, device });
    await page.locator('.shell').waitFor();
    if (path !== '/') await page.goto(`${base}${path}`);
    return page;
  };

  try {
    await suite({ url, port, root, home, userHome, call, openPage, browser, stopServer: server.stop, startServer: server.start, serverOutput: server.output });
    if (failures.length > 0) throw new Error(failures.join('\n'));
    console.log(`${name} test passed`);
  } catch (error) {
    const pages = browser.contexts().flatMap((context) => context.pages());
    for (const [index, page] of pages.entries()) {
      console.error(`page ${index}: ${page.url()}\n${(await page.locator('body').innerText().catch(() => '')).slice(0, 1500)}`);
      if (process.env.HATSTAND_SHOTS) await page.screenshot({ path: join(process.env.HATSTAND_SHOTS, `failure-${index}.png`) }).catch(() => {});
    }
    console.error(server.output().split('\n').slice(-25).join('\n'));
    console.error(failures.join('\n'));
    console.error(error);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await server.stop();
    rmSync(root, { recursive: true, force: true });
  }
}

/** Waits until something is true, and says what it was when it never is. */
export async function eventually(read, isRight, what) {
  const end = Date.now() + 15_000;
  let last;
  while (Date.now() < end) {
    last = await read();
    if (isRight(last)) return last;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`${what}: ${JSON.stringify(last)}`);
}
