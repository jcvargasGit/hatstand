import type { HatstandApi } from '@hatstand/contract/api';
import { answerSchema } from '@hatstand/contract/protocol';
import { readRunInfo, type RunInfo } from '../run-info';

/** The first of these data folders that has a server running. */
export function findServer(homes: string[]): RunInfo {
  for (const home of homes) {
    const info = readRunInfo(home);
    if (info) return info;
  }
  throw new Error('The Hatstand server is not running. Start it with: pnpm server:start');
}

/** Calls a method of the running server, with the token of the terminal. */
export async function callServer<M extends keyof HatstandApi>(server: RunInfo, method: M, args: Record<string, unknown> = {}): Promise<Awaited<ReturnType<HatstandApi[M]>>> {
  const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/${method}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${server.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const answer = answerSchema.parse(await response.json());
  if (!answer.ok) throw new Error(answer.error.message);
  return answer.result as Awaited<ReturnType<HatstandApi[M]>>;
}
