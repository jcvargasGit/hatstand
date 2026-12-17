// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CodeBlock } from '../src/components/CodeBlock';
import { MarkdownView } from '../src/components/MarkdownView';
import { contrast } from '../src/lib/today';

afterEach(cleanup);

describe('a code block', () => {
  it('colors the code of the language named after the fence', async () => {
    const { container } = render(<MarkdownView text={'```ts\nconst name = "Ana" // who\n```'} />);
    await waitFor(() => expect(container.querySelector('.code-keyword')?.textContent).toBe('const'));
    expect(container.querySelector('.code-string')?.textContent).toBe('"Ana"');
    expect(container.querySelector('.code-comment')?.textContent).toBe('// who');
    expect(container.querySelector('pre')?.textContent).toBe('const name = "Ana" // who');
    expect(screen.getByText('TypeScript')).toBeTruthy();
  });

  it('keeps every line of the code', async () => {
    const code = 'a: 1\n\n  b: 2';
    const { container } = render(<CodeBlock code={code} info="yaml" />);
    await waitFor(() => expect(container.querySelector('pre span')).toBeTruthy());
    expect(container.querySelector('pre')?.textContent).toBe(code);
  });

  it('shows a language it does not know as plain text, with its name', () => {
    const { container } = render(<MarkdownView text={'```klingon\nqapla\n```'} />);
    expect(screen.getByText('klingon')).toBeTruthy();
    expect(container.querySelector('pre')?.textContent).toBe('qapla');
    expect(container.querySelector('pre span')).toBeNull();
  });

  it('knows the language of a file by its name', () => {
    render(<CodeBlock code="{}" fileName="package.json" />);
    expect(screen.getByText('JSON')).toBeTruthy();
  });

  it('copies the code exactly', async () => {
    const user = userEvent.setup();
    render(<MarkdownView text={'```\none\n  two\n```'} />);
    await user.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(await navigator.clipboard.readText()).toBe('one\n  two');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
  });
});

const styles = readFileSync(join(__dirname, '../src/styles.css'), 'utf8');
const darkStart = styles.indexOf('@media (prefers-color-scheme: dark)');
const THEMES = { light: styles.slice(styles.indexOf(':root {'), darkStart), dark: styles.slice(darkStart, styles.indexOf('}\n}', darkStart)) };
const COLORS = ['code-keyword', 'code-string', 'code-number', 'code-function', 'code-type', 'code-property', 'muted', 'danger'];

describe('the colors of code', () => {
  it.each(Object.entries(THEMES).flatMap(([theme, block]) => COLORS.map((color) => [color, theme, block] as const)))('--%s can be read in the %s theme', (color, _theme, block) => {
    const token = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(block)?.[1] ?? '';
    expect(contrast(token(color), token('sidebar'))).toBeGreaterThanOrEqual(4.5);
  });
});
