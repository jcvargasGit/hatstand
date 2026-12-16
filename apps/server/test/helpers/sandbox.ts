import { noKeychain, prepareSandbox, type SandboxWorld } from '../../sandbox/world';
import { makeHome, type TestHome } from './home';
import { startTestServer, type TestServer } from './server';

type Sandbox = { server: TestServer; world: SandboxWorld; home: TestHome };

/** A server with the sandbox of its own, in a throwaway folder. Pass the one of before to start it again. */
export async function startSandbox(before?: { root: string }): Promise<Sandbox> {
  const base = makeHome('hatstand-sandbox-');
  const root = before?.root ?? base.root;
  const world = prepareSandbox({ root, slowMs: 20 });
  const home = { ...base, root, paths: { ...base.paths, home: world.home } };
  const server = await startTestServer({ home, userHome: world.userHome, ports: world.ports, keychain: noKeychain, settings: { keyFile: world.keyFile } });
  return { server, world, home };
}
