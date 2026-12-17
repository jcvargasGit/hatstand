// @vitest-environment jsdom
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MarkdownEditor, type MarkdownEditorMode } from '../src/components/MarkdownEditor';
import { drawnBlocks } from '../src/lib/markdown-blocks';

beforeAll(() => {
  const noRects = () => Object.assign([], { item: () => null });
  Range.prototype.getClientRects = noRects as unknown as Range['getClientRects'];
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});
afterEach(cleanup);

const TABLE = '| Name | Total |\n| --- | --- |\n| Ana | 12 |\n| Luis | 7 |';
const DIAGRAM = '```mermaid\nflowchart LR\n  A --> B\n```';
const TEXT = `Intro\n\n${TABLE}\n\nEnd`;

const stateOf = (doc: string, cursor = 0) => EditorState.create({ doc, selection: EditorSelection.cursor(cursor), extensions: [markdown({ base: markdownLanguage })] });
const drawnText = (doc: string, cursor?: number, editing = true) => drawnBlocks(stateOf(doc, cursor), editing).map(({ text }) => text);

describe('the blocks the editor draws', () => {
  it('draws tables and diagrams, and no other code', () => {
    expect(drawnText(`${TEXT}\n\n${DIAGRAM}\n\n\`\`\`ts\nconst a = 1\n\`\`\``)).toEqual([TABLE, DIAGRAM]);
  });

  it('leaves the block with the cursor as Markdown, from its first character to its last', () => {
    const start = TEXT.indexOf(TABLE);
    expect(drawnText(TEXT, start)).toEqual([]);
    expect(drawnText(TEXT, start + TABLE.length)).toEqual([]);
    expect(drawnText(TEXT, start - 1)).toEqual([TABLE]);
  });

  it('draws every block while the person is not editing', () => {
    expect(drawnText(TEXT, TEXT.indexOf(TABLE), false)).toEqual([TABLE]);
  });

  it('waits for the closing fence of a diagram', () => {
    expect(drawnText('Intro\n\n```mermaid\nflowchart LR')).toEqual([]);
  });
});

describe('the editor with a table', () => {
  const onChange = vi.fn();
  const open = async (mode: MarkdownEditorMode = 'rich') => {
    const editor = { current: null as EditorView | null };
    const props = { initialValue: TEXT, label: 'Note', placeholderText: 'Write', editorRef: editor, onChange, onLeave: () => {} };
    const { rerender } = render(<MarkdownEditor {...props} mode={mode} />);
    if (mode === 'rich') await screen.findByRole('table');
    return { view: editor.current!, setMode: (next: MarkdownEditorMode) => rerender(<MarkdownEditor {...props} mode={next} />) };
  };
  const currentLine = (view: EditorView) => view.state.doc.lineAt(view.state.selection.main.head).text;

  it('shows it drawn and keeps the text as it was', async () => {
    const { view } = await open();
    expect(within(screen.getByRole('table')).getByRole('cell', { name: 'Ana' })).toBeTruthy();
    expect(view.state.doc.toString()).toBe(TEXT);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens its Markdown in the row that was clicked', async () => {
    const { view } = await open();
    fireEvent.click(screen.getByRole('cell', { name: 'Luis' }));
    expect(currentLine(view)).toBe('| Luis | 7 |');
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    expect(view.state.doc.toString()).toBe(TEXT);
  });

  it('opens its first row from a click on the header', async () => {
    const { view } = await open();
    fireEvent.click(screen.getByRole('columnheader', { name: 'Name' }));
    expect(currentLine(view)).toBe('| Name | Total |');
  });

  it('is drawn again when the cursor leaves', async () => {
    const { view } = await open();
    fireEvent.click(screen.getByRole('cell', { name: 'Luis' }));
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    act(() => view.dispatch({ selection: { anchor: 0 } }));
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('shows the Markdown in the source mode, and remembers the cursor when it comes back', async () => {
    const { view, setMode } = await open();
    fireEvent.click(screen.getByRole('cell', { name: 'Luis' }));
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    setMode('markdown');
    expect(screen.queryByRole('table')).toBeNull();
    setMode('rich');
    expect(screen.queryByRole('table')).toBeNull();
    act(() => view.dispatch({ selection: { anchor: 0 } }));
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('is never drawn in the source mode', async () => {
    await open('markdown');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('code in the editor', () => {
  it('has the colors of its language', async () => {
    const { container } = render(<MarkdownEditor initialValue={'```ts\nconst a = 1\n```'} label="Note" placeholderText="Write" onChange={() => {}} onLeave={() => {}} />);
    await waitFor(() => expect(container.querySelector('.code-keyword')?.textContent).toBe('const'));
  });
});
