// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditedText } from '../src/hooks/useEditedText';

const save = vi.fn((_text: string) => Promise.resolve());
afterEach(() => {
  cleanup();
  save.mockClear();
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
