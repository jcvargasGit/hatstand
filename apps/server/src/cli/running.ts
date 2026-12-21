import type { HatstandApi } from '@hatstand/contract/api';
import { answerSchema } from '@hatstand/contract/protocol';
import { readRunInfo, type RunInfo } from '../run-info';

const REAL_FOLDER_SETTINGS = 'HATSTAND_HOME=~/.hatstand\n  HATSTAND_REAL_DATA=1';

/** The first of these data folders that has a server running. A server on the real folder is only named, because using real data is a choice of the person. */
export function findServer(homes: string[], realHome: string): RunInfo {
  for (const home of homes) {
    const info = readRunInfo(home);
    if (info) return info;
  }
  const help = readRunInfo(realHome)
    ? `A server is running on ${realHome}. To use it, write this in the file .env.local of the repository:\n  ${REAL_FOLDER_SETTINGS}`
    : 'Start it with: pnpm hatstand\nIf it runs on another folder, write that folder as HATSTAND_HOME in the file .env.local of the repository.';
  throw new Error(`The Hatstand server is not running on the folders this command knows:\n${homes.map((home) => `  ${home}`).join('\n')}\n${help}`);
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
