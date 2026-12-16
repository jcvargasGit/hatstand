import { randomUUID } from 'node:crypto';
import type { SessionOutput } from '@hatstand/contract/api';

/** The last text of a terminal, and where it ends counting everything the terminal wrote. */
export type KeptOutput = { text: string; end: number };

const RUN = randomUUID();

/** What comes after a position. When that text is no longer kept it gives everything, and `start` is not the position asked. */
export function outputFrom({ text, end }: KeptOutput, from?: number): SessionOutput {
  const start = end - text.length;
  if (from === undefined || from < start || from > end) return { text, start, end, run: RUN };
  return { text: text.slice(from - start), start: from, end, run: RUN };
}
