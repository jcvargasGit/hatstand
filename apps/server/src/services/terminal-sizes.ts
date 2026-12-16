type Size = { cols: number; rows: number };
type Terminal = { typedBy: string | null; askedBy: string; sizes: Map<string, Size> };

// What a terminal answers by itself: where the cursor is, what it can do, and whether it has the focus.
const ANSWERS_BY_ITSELF = /^\x1b(\[[?>]?[\d;]*[cRnuy]|\[[IO]|[P\]])/;
export const isWrittenByTheTerminal = (data: string) => ANSWERS_BY_ITSELF.test(data);

/**
 * A terminal has one size, and can be open on several pages. It follows the page that typed last.
 * Until someone types, or once that page is gone, it follows the last one that asked.
 */
export class TerminalSizes {
  private readonly terminals = new Map<string, Terminal>();

  constructor(private readonly isConnected: (page: string) => boolean) {}

  /** Whether the terminal takes this size now. */
  asks(sessionId: string, page: string, size: Size): boolean {
    const terminal = this.terminals.get(sessionId) ?? { typedBy: null, askedBy: page, sizes: new Map() };
    this.terminals.set(sessionId, terminal);
    for (const known of terminal.sizes.keys()) if (!this.isConnected(known)) terminal.sizes.delete(known);
    terminal.sizes.set(page, size);
    if (terminal.typedBy && !this.isConnected(terminal.typedBy)) terminal.typedBy = null;
    if (!terminal.typedBy) terminal.askedBy = page;
    return this.leads(sessionId, page);
  }

  /** The size the terminal must take because this page typed, or null when it already has it. */
  typed(sessionId: string, page: string): Size | null {
    const terminal = this.terminals.get(sessionId);
    if (!terminal || this.leads(sessionId, page)) {
      if (terminal) terminal.typedBy = page;
      return null;
    }
    terminal.typedBy = page;
    return terminal.sizes.get(page) ?? null;
  }

  /** The size the terminal has now. */
  now(sessionId: string): Size | null {
    const terminal = this.terminals.get(sessionId);
    return terminal?.sizes.get(terminal.typedBy ?? terminal.askedBy) ?? null;
  }

  /** Whether this page is the one the terminal follows. */
  leads(sessionId: string, page: string): boolean {
    const terminal = this.terminals.get(sessionId);
    return !terminal || (terminal.typedBy ?? terminal.askedBy) === page;
  }
}
