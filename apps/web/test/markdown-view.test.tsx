// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownView } from '../src/components/MarkdownView';

afterEach(cleanup);

const TABLE = '| Name | Total |\n| :-- | --: |\n| Ana | 12 |\n| Luis | 7 |';
const FOOTNOTE = 'Ready[^1]\n\n[^1]: Since Monday';

describe('a Markdown preview', () => {
  it('shows a table with its header and the alignment of each column', () => {
    render(<MarkdownView text={TABLE} />);
    const table = within(screen.getByRole('region', { name: 'Table' })).getByRole('table');
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Name', 'Total']);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('cell', { name: '12' }).style.textAlign).toBe('right');
  });

  it('shows a checklist that can only be read', () => {
    render(<MarkdownView text={'- [x] Done\n- [ ] Open'} />);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map(({ checked, disabled }) => ({ checked, disabled }))).toEqual([
      { checked: true, disabled: true },
      { checked: false, disabled: true },
    ]);
  });

  it('crosses out text between two marks, and leaves one mark as it is', () => {
    render(<MarkdownView text="~~old~~ and ~kept~ as written" />);
    expect(screen.getByText('old').tagName).toBe('DEL');
    expect(screen.getByText(/and ~kept~ as written/)).toBeTruthy();
  });

  it('turns an address into a link that opens outside', () => {
    render(<MarkdownView text="See https://example.com/page" />);
    const link = screen.getByRole('link', { name: 'https://example.com/page' });
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('goes to a footnote of its own text without opening a page', () => {
    const { container } = render(
      <>
        <MarkdownView text={FOOTNOTE} />
        <MarkdownView text={FOOTNOTE} />
      </>,
    );
    const ids = [...container.querySelectorAll('li[id]')].map((note) => note.id);
    expect(new Set(ids).size).toBe(2);

    const second = screen.getAllByRole('link', { name: '1' })[1]!;
    expect(second.getAttribute('target')).toBeNull();
    const scroll = vi.fn();
    document.getElementById(ids[1]!)!.scrollIntoView = scroll;
    expect(fireEvent.click(second)).toBe(false);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('keeps HTML as text and shows only the description of an image', () => {
    const { container } = render(<MarkdownView text={'<b>bold</b>\n\n![A chart](https://example.com/a.png)'} />);
    expect(screen.getByText('<b>bold</b>')).toBeTruthy();
    expect(screen.getByText('A chart')).toBeTruthy();
    expect(container.querySelector('b, img')).toBeNull();
  });

  it('still opens a file from inline code and from a table', () => {
    const onOpenPath = vi.fn();
    render(<MarkdownView text={'`/work/a.ts`\n\n| File |\n| --- |\n| [notes](/work/notes.md) |'} onOpenPath={onOpenPath} />);
    fireEvent.click(screen.getByRole('button', { name: '/work/a.ts' }));
    fireEvent.click(screen.getByRole('button', { name: 'notes' }));
    expect(onOpenPath.mock.calls).toEqual([['/work/a.ts'], ['/work/notes.md']]);
  });
});
