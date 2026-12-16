// A screen is tested as if its page were on the computer of the server. A test of another place mocks this module itself.
import { vi } from 'vitest';

vi.mock('../src/lib/connection/connect', () => ({
  serverConnection: () => ({ server: () => ({ version: '1', local: true }) }),
  onReconnected: () => () => {},
  requireConnection: () => {},
}));
