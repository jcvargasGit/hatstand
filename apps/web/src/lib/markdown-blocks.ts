import { syntaxTree } from '@codemirror/language';
import { Prec, StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state';
import { Decoration, EditorView, keymap, WidgetType, type DecorationSet } from '@codemirror/view';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MarkdownView } from '../components/MarkdownView';

export type DrawnBlock = { from: number; to: number; text: string };

const setEditing = StateEffect.define<boolean>();

const editingField = StateField.define<boolean>({
  create: () => false,
  update: (editing, transaction) => transaction.effects.reduce((latest, effect) => (effect.is(setEditing) ? effect.value : latest), editing),
});

/** Knows whether the person is in the editor. It stays on in every mode, so changing the mode does not forget it. */
export const editingTracker: Extension = [editingField, EditorView.focusChangeEffect.of((_state, focusing) => setEditing.of(focusing))];

/** The tables and diagrams to show drawn: the ones with no cursor inside, or all of them while the person is elsewhere. */
export function drawnBlocks(state: EditorState, editing: boolean): DrawnBlock[] {
  const blocks: DrawnBlock[] = [];
  for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
    const info = node.name === 'FencedCode' ? node.getChild('CodeInfo') : null;
    const isDiagram = info !== null && /^mermaid\b/i.test(state.sliceDoc(info.from, info.to)) && node.getChildren('CodeMark').length === 2;
    if (node.name !== 'Table' && !isDiagram) continue;
    const { from } = state.doc.lineAt(node.from);
    const { to } = state.doc.lineAt(node.to);
    const hasCursor = editing && state.selection.ranges.some((range) => range.from <= to && range.to >= from);
    if (!hasCursor) blocks.push({ from, to, text: state.sliceDoc(from, to) });
  }
  return blocks;
}

/** The line of the source to edit after a click: the one of the row, or the first one. The second line of a table only has dashes. */
function clickedLine(target: Element): number {
  const row = target.closest('tr');
  return row && row.rowIndex > 0 ? row.rowIndex + 1 : 0;
}

class DrawnBlockWidget extends WidgetType {
  private readonly parts = new WeakMap<HTMLElement, { root: Root; sizes: ResizeObserver | null }>();

  constructor(private readonly text: string) {
    super();
  }

  eq(other: DrawnBlockWidget) {
    return other.text === this.text;
  }

  toDOM(view: EditorView) {
    const dom = document.createElement('div');
    dom.className = 'cm-md-drawn';
    dom.title = 'Click to edit';
    const onControl = (event: Event) => event.target instanceof Element && event.target.closest('a, button') !== null;
    // Without this the editor loses the focus before the click arrives, and a field that closes on blur goes away.
    dom.addEventListener('mousedown', (event) => {
      if (!onControl(event)) event.preventDefault();
    });
    dom.addEventListener('click', (event) => {
      if (onControl(event) || !(event.target instanceof Element)) return;
      const { doc } = view.state;
      const first = doc.lineAt(view.posAtDOM(dom)).number;
      view.dispatch({ selection: { anchor: doc.line(Math.min(first + clickedLine(event.target), doc.lines)).from } });
      view.focus();
    });
    const root = createRoot(dom);
    root.render(createElement(MarkdownView, { text: this.text }));
    // A diagram is drawn later and changes the height, which the editor needs to know to place the cursor.
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => view.requestMeasure());
    sizes?.observe(dom);
    this.parts.set(dom, { root, sizes });
    return dom;
  }

  destroy(dom: HTMLElement) {
    const parts = this.parts.get(dom);
    parts?.sizes?.disconnect();
    // The editor can go away while React is rendering, and React does not allow unmounting another root then.
    queueMicrotask(() => parts?.root.unmount());
  }

  ignoreEvent() {
    return true;
  }
}

const decorationsOf = (state: EditorState): DecorationSet =>
  Decoration.set(drawnBlocks(state, state.field(editingField, false) ?? false).map(({ from, to, text }) => Decoration.replace({ widget: new DrawnBlockWidget(text), block: true }).range(from, to)));

const drawnField = StateField.define<DecorationSet>({
  create: decorationsOf,
  update(decorations, transaction) {
    const { startState, state } = transaction;
    const changed = transaction.docChanged || transaction.selection !== undefined || transaction.effects.some((effect) => effect.is(setEditing)) || syntaxTree(startState) !== syntaxTree(state);
    return changed ? decorationsOf(state) : decorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** The arrow keys step over a drawn block, as if it were not there. This enters it, so it can be edited without a mouse. */
function enterBlock(view: EditorView, forward: boolean): boolean {
  const { main } = view.state.selection;
  if (!main.empty) return false;
  const line = view.state.doc.lineAt(main.head);
  const block = drawnBlocks(view.state, true).find(({ from, to }) => (forward ? from === line.to + 1 : to === line.from - 1));
  if (!block) return false;
  const next = view.moveVertically(main, forward).head;
  const staysInLine = next !== main.head && next >= line.from && next <= line.to && view.coordsAtPos(next)?.top !== view.coordsAtPos(main.head)?.top;
  if (staysInLine) return false;
  view.dispatch({ selection: { anchor: forward ? block.from : view.state.doc.lineAt(block.to).from }, scrollIntoView: true });
  return true;
}

const arrowKeys = Prec.high(
  keymap.of([
    { key: 'ArrowDown', run: (view) => enterBlock(view, true) },
    { key: 'ArrowUp', run: (view) => enterBlock(view, false) },
  ]),
);

/** Shows each table and diagram drawn, as in a preview, until the cursor enters it. The text itself never changes. */
export const drawnMarkdownBlocks: Extension = [drawnField, arrowKeys];
