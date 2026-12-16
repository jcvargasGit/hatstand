import { join, resolve } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, powerSaveBlocker, safeStorage, shell } from 'electron';
import type { HatstandApi, HatstandEvents } from '@hatstand/contract/api';
import { canEncryptSafely, createHatstand, resolveHome, takeFolder, type DesktopPort, type NewTaskWindows, type Notice, type SecretCipher } from '@hatstand/server/container';
import { newTaskWindowQuery, windowOptions, type WindowKind } from './windows';

const WINDOW_TITLE = app.isPackaged ? 'Hatstand' : 'Hatstand (development)';

// Electron's default menu on Linux takes Ctrl+Shift+I, which is the shortcut of the backlog here.
if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

// Playwright starts Electron with --password-store=basic, which leaves Linux without a keychain.
// Only the end-to-end tests set this, so their secrets use a key that is not secret.
const testKeychain = process.platform === 'linux' && !app.isPackaged && process.env.HATSTAND_TEST_KEYCHAIN === '1';

const electronCipher: SecretCipher = {
  encrypt(plain) {
    const safe = testKeychain || canEncryptSafely({
      platform: process.platform,
      encryptionAvailable: safeStorage.isEncryptionAvailable(),
      linuxBackend: process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : undefined,
    });
    if (!safe) {
      throw new Error('The system keychain is not available, so secrets cannot be stored safely. On Linux, install and unlock a secret store such as GNOME Keyring or KWallet.');
    }
    return safeStorage.encryptString(plain);
  },
  decrypt: (sealed) => safeStorage.decryptString(sealed),
};

if (process.env.HATSTAND_HOME) app.setPath('userData', join(resolveHome(), 'electron'));
if (testKeychain) safeStorage.setUsePlainTextEncryption(true);
if (app.isPackaged && !process.env.LANG && !process.env.LC_ALL) process.env.LANG = 'en_US.UTF-8';

let mainWindow: BrowserWindow | null = null;

const headless = process.env.HATSTAND_HEADLESS === '1';
if (headless && process.platform === 'darwin') app.setActivationPolicy('accessory');

function notify({ title, body }: Notice): void {
  if (!headless) new Notification({ title, body }).show();
}

function emit<E extends keyof HatstandEvents>(event: E, payload: HatstandEvents[E]): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(event, payload);
  }
}

function createWindow(kind: WindowKind, title: string, query?: Record<string, string>): BrowserWindow {
  const window = new BrowserWindow(
    windowOptions({ kind, title, preload: join(__dirname, '../preload/index.js'), headless, dark: nativeTheme.shouldUseDarkColors }),
  );
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.on('page-title-updated', (event) => event.preventDefault());
  if (process.env.ELECTRON_RENDERER_URL) {
    const url = new URL(process.env.ELECTRON_RENDERER_URL);
    for (const [name, value] of Object.entries(query ?? {})) url.searchParams.set(name, value);
    void window.loadURL(url.toString());
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'), query ? { query } : undefined);
  }
  return window;
}

function createMainWindow(): void {
  mainWindow = createWindow('main', WINDOW_TITLE);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/** The windows a task is written in, by the draft each one shows. The drafts themselves live in a service. */
const newTaskWindows = new Map<string, BrowserWindow>();

const windows: NewTaskWindows = {
  open(draftId, onClosed) {
    const window = createWindow('new-task', 'New task', newTaskWindowQuery(draftId));
    newTaskWindows.set(draftId, window);
    window.on('closed', () => {
      onClosed();
      newTaskWindows.delete(draftId);
    });
  },
  close: (draftId) => newTaskWindows.get(draftId)?.close(),
};

async function pick(title: string, kind: 'directory' | 'file'): Promise<string | null> {
  const options = {
    title,
    properties: [kind === 'directory' ? 'openDirectory' : 'openFile', 'showHiddenFiles'] as ('openDirectory' | 'openFile' | 'showHiddenFiles')[],
  };
  const parent = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const result = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options);
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

async function openPath(target: string): Promise<void> {
  const failure = await shell.openPath(target);
  if (failure) throw new Error(failure);
}

const desktop: DesktopPort = { pick, openPath, openLink: (url) => shell.openExternal(url) };

// From source, the app runs from apps/desktop, and the scripts that update it are in the root of the repository.
const appRoot = app.isPackaged ? app.getAppPath() : resolve(app.getAppPath(), '../..');

async function bootstrap(): Promise<void> {
  const letGoOfFolder = takeFolder(resolveHome());
  app.on('quit', letGoOfFolder);
  const hatstand = await createHatstand({
    home: resolveHome(),
    keys: { cipher: electronCipher },
    emit,
    notify,
    trash: (path) => shell.trashItem(path),
    fetch,
    sleepBlocker: powerSaveBlocker,
    windows,
    desktop,
    installedApp: { platform: process.platform, isPackaged: app.isPackaged, appRoot },
  });
  const { api } = hatstand;

  ipcMain.handle('hatstand', (_event, method: string, args: unknown[]) => {
    if (!Object.hasOwn(api, method)) throw new Error(`Unknown method ${method}.`);
    const handler = api[method as keyof HatstandApi] as (...input: unknown[]) => Promise<unknown>;
    return handler(...args);
  });

  let confirmedQuit = false;
  app.on('before-quit', (event) => {
    hatstand.stopBackground();
    if (confirmedQuit || hatstand.liveSessions() === 0 || headless || process.env.HATSTAND_SKIP_QUIT_PROMPT) {
      hatstand.stopSessions();
      return;
    }
    const choice = dialog.showMessageBoxSync({
      type: 'question',
      buttons: ['Quit and stop sessions', 'Keep working'],
      defaultId: 1,
      cancelId: 1,
      message: `Stop ${hatstand.liveSessions()} running session(s)?`,
      detail: 'Each session can be resumed from its task the next time you open Hatstand.',
    });
    if (choice === 1) {
      event.preventDefault();
      return;
    }
    confirmedQuit = true;
    hatstand.stopSessions();
  });

  createMainWindow();
  app.on('browser-window-focus', () => hatstand.refreshProtection());

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app
  .whenReady()
  .then(bootstrap)
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (headless) console.error(`Hatstand could not start: ${message}`);
    else dialog.showErrorBox('Hatstand could not start', message);
    app.exit(1);
  });
