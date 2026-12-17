import type { ReactNode } from 'react';

/** A wide table scrolls inside itself, so it never pushes the panel it is in. */
export function MarkdownTable({ children }: { children?: ReactNode }) {
  return (
    <div className="markdown-table" role="region" aria-label="Table" tabIndex={0}>
      <table>{children}</table>
    </div>
  );
}
