// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkdownView } from '../src/components/MarkdownView';

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock('mermaid', () => ({ default: mermaid }));

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 320 120"><text>Start</text></svg>';
const FLOW = '```mermaid\nflowchart LR\n  A --> B\n```';

beforeEach(() => {
  mermaid.initialize.mockReset();
  mermaid.render.mockReset().mockResolvedValue({ svg: SVG });
});
afterEach(cleanup);

const drawnSvg = async () => {
  const image = (await screen.findByRole('img', { name: 'Diagram' })) as HTMLImageElement;
  return decodeURIComponent(image.src);
};

describe('a Mermaid diagram', () => {
  it('holds its place while it is drawn, and then shows it', async () => {
    render(<MarkdownView text={FLOW} />);
    expect(screen.getByRole('status', { name: 'Drawing the diagram' })).toBeTruthy();
    expect(await drawnSvg()).toContain('Start');
    expect(screen.queryByRole('status')).toBeNull();
    expect(mermaid.render).toHaveBeenCalledWith(expect.any(String), 'flowchart LR\n  A --> B');
  });

  it('is an image with its real size, so nothing in it can run', async () => {
    const { container } = render(<MarkdownView text={FLOW} />);
    const source = await drawnSvg();
    expect(source).toMatch(/^data:image\/svg\+xml/);
    expect(source).toContain('width="320"');
    expect(source).toContain('height="120"');
    expect(container.querySelector('.mermaid-diagram svg')).toBeNull();
    expect(mermaid.initialize).toHaveBeenCalledWith(expect.objectContaining({ securityLevel: 'strict' }));
  });

  it('says why it could not be drawn and shows its text', async () => {
    mermaid.render.mockRejectedValue(new Error('Parse error on line 2'));
    const { container } = render(<MarkdownView text={FLOW} />);
    expect(await screen.findByText('This diagram could not be drawn.')).toBeTruthy();
    expect(screen.getByText('Parse error on line 2')).toBeTruthy();
    expect(container.querySelector('.code-block pre')?.textContent).toBe('flowchart LR\n  A --> B');
  });

  it('draws again only when its own text changes', async () => {
    const { rerender } = render(<MarkdownView text={`Before\n\n${FLOW}`} />);
    await drawnSvg();
    rerender(<MarkdownView text={`After\n\n${FLOW}`} />);
    expect(mermaid.render).toHaveBeenCalledTimes(1);
    rerender(<MarkdownView text={`After\n\n${FLOW.replace('B', 'C')}`} />);
    await waitFor(() => expect(mermaid.render).toHaveBeenCalledTimes(2));
  });
});
