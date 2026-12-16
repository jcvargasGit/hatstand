import { expect, it, vi } from 'vitest';
import type { HatstandApi } from '@hatstand/contract/api';
import { createDispatch } from '../src/transport/dispatch';

it('says that a method is not connected only when its arguments are right', async () => {
  const none = () => true;
  const dispatch = createDispatch({ api: {} as HatstandApi, exists: { client: none, task: none, session: none, guide: none }, onWrite: vi.fn(), log: vi.fn(), logBug: vi.fn() });
  const caller = { deviceId: 'd', connectionId: 'c', local: true };
  expect(await dispatch('archiveClient', { companyId: 'acme' }, caller)).toMatchObject({ ok: false, error: { code: 'NOT_MIGRATED' } });
  expect(await dispatch('archiveClient', {}, caller)).toMatchObject({ ok: false, error: { code: 'INVALID_PARAMS' } });
});
