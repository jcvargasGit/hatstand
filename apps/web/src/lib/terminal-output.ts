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
  let run: string | null = null;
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
      const first = await read(shown).catch(() => null);
      // A server that started again counts from zero, so the position of before would cut its text.
      const isOtherRun = first !== null && run !== null && first.run !== run;
      const output = isOtherRun ? await read(0).catch(() => null) : first;
      if (!output || reading !== lastRead) return;
      // While it has nothing of this terminal, what is on the screen is still worth reading.
      if ((isOtherRun || output.start !== shown) && output.text !== '') clear();
      run = output.run;
      if (output.text !== '') write(output.text);
      shown = output.end;
      newerThan(pending ?? [], output.end).forEach(show);
      pending = null;
    },
  };
}
