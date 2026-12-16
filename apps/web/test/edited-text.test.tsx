// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bridge } from '@hatstand/contract/api';
import { newTaskDraftSchema } from '@hatstand/contract/new-task-draft';
import { KeyRow } from '../src/components/KeyRow';
import { useDraftSaving } from '../src/hooks/useDraftSaving';
import { useEditedText } from '../src/hooks/useEditedText';

const save = vi.fn((_text: string) => Promise.resolve(true));
afterEach(() => {
  cleanup();
  save.mockClear();
  vi.useRealTimers();
});

function Field({ saved, label = 'Text' }: { saved: string; label?: string }) {
  const { text, change, commit } = useEditedText(saved, save);
  return <input aria-label={label} value={text} onChange={(event) => change(event.target.value)} onBlur={commit} />;
}
const input = () => screen.getByLabelText<HTMLInputElement>('Text');
const asksBeforeLeaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

describe('a text that can also change on another device', () => {
  it('shows the new one, and leaving the field does not bring the old one back', () => {
    const { rerender } = render(<Field saved="old" />);
    rerender(<Field saved="new" />);
    expect(input().value).toBe('new');
    fireEvent.focus(input());
    fireEvent.blur(input());
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps what the person is writing, saves it once, and shows later changes again', async () => {
    const { rerender } = render(<Field saved="old" />);
    fireEvent.change(input(), { target: { value: 'mine' } });
    rerender(<Field saved="theirs" />);
    expect(input().value).toBe('mine');
    await act(async () => void fireEvent.blur(input()));
    fireEvent.blur(input());
    expect(save.mock.calls).toEqual([['mine']]);
    rerender(<Field saved="later" />);
    expect(input().value).toBe('later');
  });

  it('stays in the field when it was refused, and is saved again on leaving it', async () => {
    save.mockResolvedValueOnce(false);
    render(<Field saved="old" />);
    fireEvent.change(input(), { target: { value: 'mine' } });
    await act(async () => void fireEvent.blur(input()));
    expect(input().value).toBe('mine');
    expect(asksBeforeLeaving()).toBe(true);
    await act(async () => void fireEvent.blur(input()));
    expect(save.mock.calls).toEqual([['mine'], ['mine']]);
  });

  it('is saved when its page goes away without leaving the field', () => {
    const { unmount } = render(<Field saved="old" />);
    fireEvent.change(input(), { target: { value: 'mine' } });
    unmount();
    expect(save.mock.calls).toEqual([['mine']]);
  });
});

it('asks before the tab closes while any field has text that is not saved', async () => {
  const [one, two] = [renderHook(() => useEditedText('a', save)), renderHook(() => useEditedText('b', save))];
  expect(asksBeforeLeaving()).toBe(false);
  act(() => one.result.current.change('a2'));
  act(() => two.result.current.change('b2'));
  await act(async () => one.result.current.commit());
  expect(asksBeforeLeaving()).toBe(true);
  await act(async () => two.result.current.commit());
  expect(asksBeforeLeaving()).toBe(false);
});

it('the note of a key that was refused stays where it was written, with the reason', async () => {
  const refuse = vi.fn(() => Promise.reject(new Error('This note is too long.')));
  render(<KeyRow name="API_KEY" info={{ name: 'API_KEY', note: 'old' }} purpose="" isSecret now={new Date()} onSave={vi.fn()} onDelete={vi.fn()} onNote={refuse} />);
  const note = screen.getByLabelText<HTMLInputElement>('Note for API_KEY');
  fireEvent.change(note, { target: { value: 'a long note' } });
  await act(async () => void fireEvent.blur(note));
  expect(note.value).toBe('a long note');
  expect(screen.getByText('This note is too long.')).toBeTruthy();
});

describe('the form of a new task', () => {
  const form = (title: string) => newTaskDraftSchema.parse({ companyId: 'acme', title });
  const write = (answer: () => Promise<string | null>) => {
    const invoke = vi.fn(answer);
    window.hatstand = { invoke, on: () => () => {} } as unknown as Bridge;
    vi.useFakeTimers();
    const view = renderHook(({ title }) => useDraftSaving(form(title), true), { initialProps: { title: '' } });
    const type = async (title: string) => {
      view.rerender({ title });
      await act(() => vi.advanceTimersByTimeAsync(1000));
    };
    return { invoke, type };
  };

  it('leaves the backlog when it is emptied again', async () => {
    const { invoke, type } = write(async () => 'draft-1');
    await type('Half');
    await type('');
    expect(invoke).toHaveBeenLastCalledWith('saveTaskDraft', 'draft-1', expect.objectContaining({ title: '' }));
  });

  it('asks before the tab closes while its draft was refused', async () => {
    const { type } = write(() => Promise.reject(new Error('No.')));
    await type('Half');
    expect(asksBeforeLeaving()).toBe(true);
  });
});
