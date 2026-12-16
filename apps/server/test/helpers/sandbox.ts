import { vi } from 'vitest';
import { noKeychain, prepareSandbox, type SandboxWorld } from '../../sandbox/world';
import { systemDesktop } from '../../src/platform/system-apps';
import { makeHome, type TestHome } from './home';
import { startTestServer, type TestServer } from './server';

type Sandbox = { server: TestServer; world: SandboxWorld; home: TestHome };

/** A server with the sandbox of its own, in a throwaway folder. Pass the one of before to start it again. */
export async function startSandbox(before?: { root: string }): Promise<Sandbox> {
  const base = makeHome('hatstand-sandbox-');
  const root = before?.root ?? base.root;
  const world = prepareSandbox({ root, slowMs: 20 });
  const home = { ...base, root, paths: { ...base.paths, home: world.home } };
  // As the sandbox does, so agents and git never read the settings of the person.
  vi.stubEnv('HOME', world.userHome);
  // The commands of the sandbox only write down what they would open.
  const desktop = systemDesktop(world.ports.tools, { DISPLAY: ':0' });
  const server = await startTestServer({ home, userHome: world.userHome, ports: { ...world.ports, desktop }, keychain: noKeychain, settings: { keyFile: world.keyFile } });
  return { server, world, home };
}
