import { describe, expect, it } from 'vitest';
import { insertBlock, insertLink, toggleInline, toggleLinePrefix, type FormatEdit } from '../src/lib/markdown-format';

const apply = (text: string, edit: FormatEdit) => ({
  text: text.slice(0, edit.from) + edit.insert + text.slice(edit.to),
  selected: (text.slice(0, edit.from) + edit.insert + text.slice(edit.to)).slice(edit.selectionFrom, edit.selectionTo),
});

describe('inline formats', () => {
  it('wraps the selected words in bold and keeps them selected', () => {
    expect(apply('make it bold', toggleInline('make it bold', 8, 12, 'bold'))).toEqual({ text: 'make it **bold**', selected: 'bold' });
  });

  it('removes the marks when the selection is already bold', () => {
    expect(apply('a **b** c', toggleInline('a **b** c', 4, 5, 'bold'))).toEqual({ text: 'a b c', selected: 'b' });
  });

  it('puts the cursor between the marks when nothing is selected', () => {
    const edit = toggleInline('x', 1, 1, 'code');
    expect(apply('x', edit).text).toBe('x``');
    expect([edit.selectionFrom, edit.selectionTo]).toEqual([2, 2]);
  });

  it('adds italic inside bold text instead of breaking the bold marks', () => {
    expect(apply('**b**', toggleInline('**b**', 2, 3, 'italic')).text).toBe('***b***');
  });
});

describe('links', () => {
  it('uses the selection as the label and selects the address to type over', () => {
    expect(apply('see docs', insertLink('see docs', 4, 8))).toEqual({ text: 'see [docs](https://)', selected: 'https://' });
  });

  it('writes a placeholder label when nothing is selected', () => {
    expect(apply('', insertLink('', 0, 0)).text).toBe('[link](https://)');
  });
});

describe('line formats', () => {
  it('turns every selected line into a checklist item', () => {
    expect(apply('one\ntwo\nthree', toggleLinePrefix('one\ntwo\nthree', 1, 5, 'checklist')).text).toBe('- [ ] one\n- [ ] two\nthree');
  });

  it('removes the prefix when every line already has it', () => {
    expect(apply('- a\n- b', toggleLinePrefix('- a\n- b', 0, 7, 'bullet')).text).toBe('a\nb');
  });

  it('replaces another list or heading prefix instead of stacking them', () => {
    expect(apply('- item', toggleLinePrefix('- item', 3, 3, 'numbered')).text).toBe('1. item');
    expect(apply('# Title', toggleLinePrefix('# Title', 3, 3, 'heading')).text).toBe('## Title');
  });

  it('formats only the line with the cursor', () => {
    expect(apply('a\nb\nc', toggleLinePrefix('a\nb\nc', 2, 2, 'heading')).text).toBe('a\n## b\nc');
  });
});

describe('crossed-out text and quotes', () => {
  it('crosses out the selected words, and undoes it', () => {
    expect(apply('old', toggleInline('old', 0, 3, 'strike'))).toEqual({ text: '~~old~~', selected: 'old' });
    expect(apply('~~old~~', toggleInline('~~old~~', 2, 5, 'strike')).text).toBe('old');
  });

  it('quotes a list without losing it, and undoes it', () => {
    expect(apply('- a\n- b', toggleLinePrefix('- a\n- b', 0, 7, 'quote')).text).toBe('> - a\n> - b');
    expect(apply('> - a\n> - b', toggleLinePrefix('> - a\n> - b', 0, 11, 'quote')).text).toBe('- a\n- b');
  });
});

describe('blocks', () => {
  it('writes a table after the line with the cursor, with empty lines around it', () => {
    const { text, selected } = apply('before\nafter', insertBlock('before\nafter', 2, 2, 'table'));
    expect(text).toBe('before\n\n| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n\nafter');
    expect(selected).toBe('Column 1');
  });

  it('uses the empty line with the cursor, and leaves a line to keep writing', () => {
    expect(apply('', insertBlock('', 0, 0, 'diagram'))).toEqual({ text: '```mermaid\nflowchart LR\n  Start --> End\n```\n', selected: 'Start --> End' });
    expect(apply('a\n\n', insertBlock('a\n\n', 3, 3, 'codeblock')).text).toBe('a\n\n```\ncode\n```\n');
  });

  it('turns the selected lines into code', () => {
    expect(apply('one\ntwo', insertBlock('one\ntwo', 1, 5, 'codeblock'))).toEqual({ text: '```\none\ntwo\n```\n', selected: 'one\ntwo' });
  });

  it('uses a longer fence for code that has one inside', () => {
    expect(apply('```\nx\n```', insertBlock('```\nx\n```', 0, 9, 'codeblock')).text).toBe('````\n```\nx\n```\n````\n');
  });
});
