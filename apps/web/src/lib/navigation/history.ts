// The page this tab shows, kept in the history of the browser.
import { addressOf, pageAt, stateOf, type Page, type PageState } from './page';

// The Electron app of today opens a file, which has no addresses, so there the page is only kept in memory.
const hasAddresses = () => location.protocol !== 'file:';

const currentPage = () => (hasAddresses() ? pageAt(location, (history.state ?? {}) as PageState) : ({ kind: 'today', companyId: null } as const));

type Navigation = { page: Page | null };

let current: Navigation | null = null;
const listeners = new Set<() => void>();

const show = (page: Page | null) => {
  current = { page };
  listeners.forEach((listener) => listener());
};

const samePlace = (page: Page) => addressOf(page) === location.pathname + location.search;

export const navigation = {
  read: (): Navigation => (current ??= { page: currentPage() }),
  subscribe: (listener: () => void) => {
    const onBack = () => {
      // Leaving a field saves it, and Back leaves it without telling it.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      show(currentPage());
    };
    if (listeners.size === 0) window.addEventListener('popstate', onBack);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('popstate', onBack);
      current = null;
    };
  },
  go: (page: Page) => {
    if (hasAddresses()) history[samePlace(page) ? 'replaceState' : 'pushState'](stateOf(page), '', addressOf(page));
    show(page);
  },
  /** For a page that has nothing to come back to, such as a form that was saved. */
  replace: (page: Page) => {
    if (hasAddresses()) history.replaceState(stateOf(page), '', addressOf(page));
    show(page);
  },
};
