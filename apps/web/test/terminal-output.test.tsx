// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bridge, SessionOutput } from '@hatstand/contract/api';
import { createTerminalReader, newerThan } from '../src/lib/terminal-output';

const written = vi.hoisted(() => [] as string[]);

vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    cols = 80;
    rows = 24;
    options = {};
    modes = { mouseTrackingMode: 'none' };
    buffer = { active: { type: 'normal' } };
    unicode = { activeVersion: '' };
    loadAddon() {}
    attachCustomKeyEventHandler() {}
    open() {}
    focus() {}
    dispose() {}
    onData() {
      return { dispose() {} };
    }
    write(data: string) {
      written.push(data);
    }
  },
}));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { proposeDimensions() {} } }));
vi.mock('@xterm/addon-unicode11', () => ({ Unicode11Addon: class {} }));
vi.mock('@xterm/addon-web-links', () => ({ WebLinksAddon: class {} }));

const { TerminalView } = await import('../src/components/TerminalView');

let send: (event: { sessionId: string; data: string; end: number }) => void;
let finishRead: (output: SessionOutput) => void;

beforeEach(() => {
  written.length = 0;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.hatstand = {
    invoke: vi.fn((method: string) => (method === 'readSessionOutput' ? new Promise<SessionOutput>((resolve) => (finishRead = resolve)) : Promise.resolve(undefined))),
    on: (event: string, listener: typeof send) => {
      if (event === 'session-data') send = listener;
      return () => {};
    },
  } as unknown as Bridge;
});

afterEach(cleanup);

describe('a terminal after the connection was lost', () => {
  /** A terminal that keeps only the last characters, as the server does. */
  function setup(kept: number) {
    let all = '';
    let screen = '';
    let reading = true;
    let run = 1;
    const reader = createTerminalReader({
      read: async (from) => {
        const start = Math.max(0, all.length - kept);
        return from < start || from > all.length ? { text: all.slice(start), start, end: all.length, run: `${run}` } : { text: all.slice(from), start: from, end: all.length, run: `${run}` };
      },
      write: (text) => (screen += text),
      clear: () => (screen = ''),
    });
    const print = (data: string) => {
      all += data;
      if (reading) reader.receive({ data, end: all.length });
    };
    return { reader, print, screen: () => screen, lose: () => (reading = false), find: () => ((reading = true), reader.catchUp()), restart: () => ((all = ''), (run += 1)) };
  }

  it('shows what it missed, once', async () => {
    const { reader, print, screen, lose, find } = setup(1000);
    print('one ');
    await reader.catchUp();
    print('two ');
    lose();
    print('three ');
    const back = find();
    print('four ');
    await back;
    print('five');
    expect(screen()).toBe('one two three four five');
  });

  it('starts over when what it missed is no longer kept', async () => {
    const { reader, print, screen, lose, find } = setup(5);
    await reader.catchUp();
    print('one ');
    lose();
    print('a long text that is gone');
    await find();
    expect(screen()).toBe(' gone');
  });

  it('keeps what it shows when the server started again and has nothing', async () => {
    const { reader, print, screen, lose, find, restart } = setup(1000);
    await reader.catchUp();
    print('the last words');
    lose();
    restart();
    await find();
    expect(screen()).toBe('the last words');
    print(' of now');
    expect(screen()).toBe('the last words of now');
  });

  it('never mixes two runs of the server, also when the new one already wrote more', async () => {
    const { reader, print, screen, lose, find, restart } = setup(1000);
    await reader.catchUp();
    print('old text');
    lose();
    restart();
    print('a longer text of the agent that was resumed');
    await find();
    expect(screen()).toBe('a longer text of the agent that was resumed');
  });
});

describe('opening the terminal of a running session', () => {
  it('shows output that arrives while it reads the earlier output once, and keeps what comes after', async () => {
    render(<TerminalView sessionId="s1" />);
    send({ sessionId: 's1', data: 'fake claude is ready\r\n', end: 22 });
    send({ sessionId: 's1', data: 'heard: x', end: 30 });
    await act(async () => finishRead({ text: 'fake claude is ready\r\n', start: 0, end: 22, run: '1' }));
    send({ sessionId: 's1', data: '!', end: 31 });
    send({ sessionId: 'other', data: 'not mine', end: 8 });
    expect(written.join('')).toBe('fake claude is ready\r\nheard: x!');
  });

  it('keeps only the chunks that end after the read', () => {
    expect(newerThan([{ end: 5 }, { end: 9 }, { end: 12 }], 9)).toEqual([{ end: 12 }]);
  });
});
