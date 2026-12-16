import type { SessionOutput } from '@hatstand/contract/api';

type Chunk = { data: string; end: number };
type Screen = {
  read(from: number): Promise<SessionOutput>;
  write(text: string): void;
  clear(): void;
};

// Output that arrives while the terminal reads what was already printed is both queued and
// part of that read. Each chunk carries where it ends in the session's output, so only the
// chunks that end after the read are written again.
export function newerThan<Item extends { end: number }>(pending: Item[], readUpTo: number): Item[] {
  return pending.filter((chunk) => chunk.end > readUpTo);
}

/** Keeps a terminal up to date, also after the connection was lost: it shows what is missing, and repeats nothing. */
export function createTerminalReader({ read, write, clear }: Screen) {
  let shown = 0;
  let pending: Chunk[] | null = [];
  let lastRead = 0;

  const show = ({ data, end }: Chunk) => {
    write(data);
    shown = end;
  };
  return {
    receive(chunk: Chunk): void {
      if (pending) pending.push(chunk);
      else show(chunk);
    },
    async catchUp(): Promise<void> {
      lastRead += 1;
      const reading = lastRead;
      pending = [];
      const output = await read(shown).catch(() => null);
      if (!output || reading !== lastRead) return;
      // A server that started again has nothing of this terminal. What is on the screen is still worth reading.
      if (output.start !== shown && output.text !== '') clear();
      if (output.text !== '') write(output.text);
      shown = output.end;
      newerThan(pending ?? [], output.end).forEach(show);
      pending = null;
    },
  };
}
