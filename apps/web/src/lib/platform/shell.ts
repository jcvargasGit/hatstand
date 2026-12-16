// The window of the desktop, when the page is in one. A browser has none.
import type { HatstandShell } from '@hatstand/contract/shell';

declare global {
  interface Window {
    hatstandShell?: HatstandShell;
  }
}

export const shell = (): HatstandShell | undefined => window.hatstandShell;
