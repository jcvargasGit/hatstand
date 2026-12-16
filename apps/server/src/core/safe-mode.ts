import { HatstandError } from './errors';

export const SAFE_MODE_MESSAGE = 'Safe mode is on, so Hatstand does not change anything outside its own folder. To allow it, start the server with HATSTAND_SAFE_MODE=off.';

/** Stops what would change the computer of the person outside the data folder. */
export function refuseInSafeMode(safeMode: boolean): void {
  if (safeMode) throw new HatstandError('REFUSED', SAFE_MODE_MESSAGE);
}
