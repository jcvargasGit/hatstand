import type { MouseEvent } from 'react';

/**
 * Folds or unfolds the section of a heading that stays at the top while its content scrolls.
 * The place of that heading can be far above, so after folding the list would show something else.
 */
export function toggleInView(event: MouseEvent<HTMLElement>, isOpen: boolean, toggle: () => void): void {
  const section = event.currentTarget.closest('[data-fold-section]');
  toggle();
  if (isOpen) requestAnimationFrame(() => section?.scrollIntoView?.({ block: 'nearest' }));
}
