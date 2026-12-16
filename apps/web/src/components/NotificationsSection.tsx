import { Bell } from 'lucide-react';
import { useAction } from '../hooks/useAction';
import { turnNotifications, useNotificationState } from '../lib/platform/notifications';

const HINTS = {
  on: 'You get one when a session waits for you or a review has news, while Hatstand is open in this browser.',
  off: 'The browser asks for your permission the first time.',
  blocked: 'This browser blocks them for Hatstand. Allow them in the settings of the page, and turn them on here.',
  unsupported: 'This browser has no notifications.',
};

export function NotificationsSection() {
  const state = useNotificationState();
  const { error, busy, run } = useAction();
  if (state === 'always') return null;
  return (
    <section className="settings-section stacked" aria-labelledby="settings-notifications">
      <h2 id="settings-notifications">
        <Bell size={17} />
        Notifications
      </h2>
      <label className="check">
        <input type="checkbox" checked={state === 'on'} disabled={busy || state === 'unsupported'} onChange={(event) => void run(() => turnNotifications(event.target.checked))} />
        <span>Show notifications in this browser</span>
      </label>
      <p className="hint">{HINTS[state]}</p>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
