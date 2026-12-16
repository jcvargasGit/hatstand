// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bridge, ComputerFeatures } from '@hatstand/contract/api';
import type { HatstandShell } from '@hatstand/contract/shell';
import { KeyProtectionSection } from '../src/components/KeyProtectionSection';
import { NotificationsSection } from '../src/components/NotificationsSection';
import { OpenInEditorButton } from '../src/components/OpenInEditorButton';
import { PathPicker } from '../src/components/PathPicker';
import { UnlockKeysDialog } from '../src/components/UnlockKeysDialog';
import { api } from '../src/lib/api';
import { CallFailed } from '../src/lib/connection/call-failed';
import { notify, onNotificationClick, showWaitingCount, turnNotifications } from '../src/lib/platform/notifications';
import { can, learnFeatures, newTaskShortcut, openDraftTab, openedHere } from '../src/lib/platform/platform';

const server = vi.hoisted(() => ({ connection: null as { server(): { version: string; local: boolean } } | null }));
vi.mock('../src/lib/connection/connect', () => ({ serverConnection: () => server.connection, onReconnected: () => () => {} }));

const invoke = vi.fn<(method: string, ...args: unknown[]) => Promise<unknown>>();
const answers = (given: Record<string, unknown>) => invoke.mockImplementation(async (method) => given[method]);
const inBrowser = (local: boolean) => {
  server.connection = { server: () => ({ version: '1', local }) };
};
/** The page is in the window of the desktop. */
const inWindow = () => {
  const shell = { version: 1, notify: vi.fn(), onNotificationClick: vi.fn(() => () => {}), setWaitingCount: vi.fn() } satisfies HatstandShell;
  window.hatstandShell = shell;
  return shell;
};
const features = (desktopSession: ComputerFeatures['desktopSession']) => ({ desktopSession }) as ComputerFeatures;

beforeEach(() => {
  server.connection = null;
  delete window.hatstandShell;
  invoke.mockReset();
  window.hatstand = { invoke, on: () => () => {} } as unknown as Bridge;
  learnFeatures(features({ ok: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('what this device can do', () => {
  it('opens things on the computer of the server only from that computer, and when it has a desktop', () => {
    inBrowser(true);
    expect([can('open-on-server'), can('reserved-shortcuts')]).toEqual([true, false]);
    learnFeatures(features({ ok: false, reason: 'There is no desktop session.' }));
    expect(can('open-on-server')).toBe(false);
    learnFeatures(features({ ok: true }));
    inBrowser(false);
    expect(can('open-on-server')).toBe(false);
  });

  it('offers a path to copy where it cannot open the folder', () => {
    inBrowser(false);
    answers({ detectEditor: 'VS Code' });
    render(<OpenInEditorButton companyId="acme" path="/code/api" what="api" />);
    expect(screen.getByRole('button', { name: 'Copy the path of api' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Open/ })).toBeNull();
  });

  it('does not offer the shortcut that a browser keeps', () => {
    inBrowser(true);
    expect(newTaskShortcut()).toBeUndefined();
    inWindow();
    expect(newTaskShortcut()).toBeTruthy();
  });
});

describe('choosing a folder', () => {
  it('goes through the folders of the server', async () => {
    inBrowser(false);
    const home = { path: '/home/ana', parent: '/home', entries: [{ name: '.config', kind: 'directory' }, { name: 'code', kind: 'directory' }] };
    invoke.mockImplementation(async (_method, _kind, path) => (path === '/home/ana/code' ? { path, parent: '/home/ana', entries: [] } : home));
    const onSelect = vi.fn();
    render(<PathPicker kind="directory" label="Repositories" browseLabel="Choose folder" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose folder' }));
    expect(await screen.findByText(/not the ones of this device/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '.config' })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'code' }));
    await screen.findByText('/home/ana/code');
    await userEvent.click(screen.getByRole('button', { name: 'Choose this folder' }));
    expect(onSelect).toHaveBeenCalledWith('/home/ana/code');
    expect(invoke).not.toHaveBeenCalledWith('pickDirectory', expect.anything());
  });
});

describe('a call that needs the keys while they are closed', () => {
  const locked = new CallFailed('KEYS_LOCKED', 'The keys are closed.');
  let isOpen = false;
  beforeEach(() => {
    isOpen = false;
    invoke.mockImplementation(async (method) => {
      if (method === 'keyProtection') return { protection: 'passphrase', open: isOpen, canUseKeychain: false };
      if (method === 'unlockKeys') isOpen = true;
      else if (!isOpen) throw locked;
      return 'done';
    });
  });

  it('asks for the passphrase once, and is made again', async () => {
    render(<UnlockKeysDialog />);
    const calls = [api.setSecret('acme', 'API_KEY', 'made-up'), api.startSession('7')];
    await userEvent.type(await screen.findByLabelText('Passphrase'), 'a long passphrase');
    await userEvent.click(screen.getByRole('button', { name: 'Open the keys' }));
    expect(await Promise.all(calls)).toEqual(['done', 'done']);
    expect(invoke).toHaveBeenCalledWith('unlockKeys', 'a long passphrase');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fails when the person cancels, and a page that only reads never asks', async () => {
    render(<UnlockKeysDialog />);
    await expect(api.getSnapshot()).rejects.toBe(locked);
    expect(screen.queryByRole('dialog')).toBeNull();
    const saving = expect(api.setSecret('acme', 'API_KEY', 'made-up')).rejects.toBe(locked);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await saving;
  });
});

describe('the protection of the keys', () => {
  it('changes to a passphrase written twice', async () => {
    answers({ keyProtection: { protection: 'key-file', open: true, canUseKeychain: false } });
    render(<KeyProtectionSection />);
    expect((await screen.findByRole<HTMLInputElement>('radio', { name: /keychain/ })).disabled).toBe(true);
    await userEvent.click(screen.getByRole('radio', { name: /A passphrase/ }));
    await userEvent.type(screen.getByLabelText('Passphrase'), 'a long passphrase');
    await userEvent.type(screen.getByLabelText('Write it again'), 'another one');
    await userEvent.click(screen.getByRole('button', { name: 'Protect the keys this way' }));
    expect(await screen.findByText('The two passphrases are not the same.')).toBeTruthy();
    await userEvent.clear(screen.getByLabelText('Write it again'));
    await userEvent.type(screen.getByLabelText('Write it again'), 'a long passphrase');
    await userEvent.click(screen.getByRole('button', { name: 'Protect the keys this way' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('chooseKeyProtection', 'passphrase', 'a long passphrase'));
  });
});

describe('a task being written in its own tab', () => {
  it('opens the tab before saving, and gives it the address after', async () => {
    inBrowser(true);
    const tab = { location: { href: '' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    await openDraftTab(async () => {
      expect(open).toHaveBeenCalled();
      return 'draft-1';
    }, (id) => `/new/${id}`);
    expect(new URL(tab.location.href).pathname).toBe('/new/draft-1');
    expect([openedHere('draft-1'), openedHere('draft-2'), openedHere(undefined)]).toEqual([true, false, true]);
  });

  it('closes the tab when the draft was not saved', async () => {
    inBrowser(true);
    const tab = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    await expect(openDraftTab(() => Promise.reject(new Error('No.')), String)).rejects.toThrow('No.');
    expect(tab.close).toHaveBeenCalled();
  });
});

describe('in the window of the desktop', () => {
  it('opens the address of the draft once it is saved, and never an empty window', async () => {
    inBrowser(true);
    inWindow();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await openDraftTab(async () => {
      expect(open).not.toHaveBeenCalled();
      return 'draft-1';
    }, (id) => `/new/${id}`);
    expect(open).toHaveBeenCalledExactlyOnceWith(`${location.origin}/new/draft-1`, '_blank');
    expect(openedHere('draft-1')).toBe(true);
  });

  it('shows notices with no permission to ask for, and the sessions that wait on its icon', () => {
    const shell = inWindow();
    const notice = { id: 'n1', title: 'A session is waiting for you', body: 'Pay faster', taskId: '7' };
    notify(notice);
    expect(shell.notify).toHaveBeenCalledExactlyOnceWith(notice);
    const opened = vi.fn();
    onNotificationClick(opened);
    expect(shell.onNotificationClick).toHaveBeenCalledWith(opened);
    showWaitingCount(2);
    expect(shell.setWaitingCount).toHaveBeenCalledWith(2);
    const { container } = render(<NotificationsSection />);
    expect(container.childElementCount).toBe(0);
  });
});

describe('notifications', () => {
  const notice = { id: 'n1', title: 'A session is waiting for you', body: 'Pay faster', taskId: '7' };
  const shown: { title: string; options?: NotificationOptions; onclick: (() => void) | null; close: () => void }[] = [];
  class FakeNotification {
    static permission = 'default';
    static requestPermission = async () => (FakeNotification.permission = 'granted');
    onclick: (() => void) | null = null;
    constructor(
      readonly title: string,
      readonly options?: NotificationOptions,
    ) {
      shown.push(this);
    }
    close = () => {};
  }

  it('are off until the person turns them on, and a click opens the task', async () => {
    vi.stubGlobal('Notification', FakeNotification);
    vi.spyOn(window, 'focus').mockImplementation(() => {});
    notify(notice);
    expect(shown).toEqual([]);
    await turnNotifications(true);
    notify(notice);
    expect(shown).toMatchObject([{ title: 'Pay faster', options: { tag: 'n1' } }]);
    const opened = vi.fn();
    onNotificationClick(opened);
    shown[0]?.onclick?.();
    expect(opened).toHaveBeenCalledWith('7');
  });
});
