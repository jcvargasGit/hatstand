// One window that shows the web app of the server. It has no data, no screens and no special permission.
import { join, resolve } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, session, shell, type IpcMainEvent, type WebContents } from 'electron';
import { shellNoticeSchema, waitingCountSchema } from '@hatstand/contract/shell';
import { CHANNELS } from '../channels';
import { isOfServer, newWindowTarget, serverOrigin } from './addresses';
import { windowOptions, type WindowKind } from './windows';

const ALLOWED_PERMISSIONS = new Set(['notifications', 'clipboard-sanitized-write']);
const CANCELLED = -3;
const REMEMBERED_NOTICES = 100;

const headless = process.env.HATSTAND_HEADLESS === '1';
if (headless && process.platform === 'darwin') app.setActivationPolicy('accessory');
// Electron's default menu on Linux takes Ctrl+Shift+I, which is the shortcut of the backlog here.
if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
// What the window remembers, such as its access to the server, goes with the data folder when there is one.
if (process.env.HATSTAND_HOME) app.setPath('userData', join(resolve(process.env.HATSTAND_HOME), 'electron'));

/** The installed app has its icon already. */
const icon = app.isPackaged ? undefined : join(__dirname, '../../build/icon.png');

let mainWindow: BrowserWindow | null = null;

const optionsOf = (kind: WindowKind) =>
  windowOptions({
    kind,
    title: kind === 'new-task' ? 'New task' : app.isPackaged ? 'Hatstand' : 'Hatstand (development)',
    preload: join(__dirname, '../preload/index.js'),
    headless,
    icon,
    dark: nativeTheme.shouldUseDarkColors,
  });

/** `address` is the page that did not load, so trying again opens the same one. */
function showOffline(contents: WebContents, origin: string, address: string): void {
  void contents.loadFile(join(__dirname, '../renderer/index.html'), { query: { server: origin, address } });
}

/** The rules of every page: where it can go, what it can open, and what happens when it closes. */
function protect(contents: WebContents, origin: string): void {
  const stayHere = (event: Electron.Event, url: string) => {
    if (!isOfServer(url, origin)) event.preventDefault();
  };
  contents.on('will-navigate', (event) => stayHere(event, event.url));
  contents.on('will-redirect', (event) => stayHere(event, event.url));
  contents.setWindowOpenHandler(({ url }) => {
    const target = newWindowTarget(url, origin);
    if (target === 'browser') void shell.openExternal(url);
    return target === 'draft' ? { action: 'allow', overrideBrowserWindowOptions: optionsOf('new-task') } : { action: 'deny' };
  });
  contents.on('did-fail-load', (_event, code, _reason, url, isMainFrame) => {
    if (isMainFrame && code !== CANCELLED && isOfServer(url, origin)) showOffline(contents, origin, url);
  });
  // Electron closes without a word when the page asks to wait, so the question is here.
  contents.on('will-prevent-unload', (event) => {
    const window = BrowserWindow.fromWebContents(contents);
    if (!window) return;
    const choice = dialog.showMessageBoxSync(window, {
      type: 'question',
      buttons: ['Leave', 'Stay'],
      defaultId: 1,
      cancelId: 1,
      message: 'Leave with text that is not saved?',
      detail: 'Hatstand could not save the last changes yet. If you leave now, they can be lost.',
    });
    if (choice === 0) event.preventDefault();
  });
}

function openMainWindow(origin: string, path = '/'): void {
  const window = new BrowserWindow(optionsOf('main'));
  mainWindow = window;
  window.on('closed', () => {
    mainWindow = null;
  });
  // A failed load is told by did-fail-load, which shows the page of no server.
  window.loadURL(`${origin}${path}`).catch(() => undefined);
}

function answerThePage(origin: string): void {
  const shown = new Set<string>();
  const isFromServer = (event: IpcMainEvent) => event.senderFrame !== null && isOfServer(event.senderFrame.url, origin);

  ipcMain.on(CHANNELS.notify, (event, given: unknown) => {
    const notice = shellNoticeSchema.safeParse(given);
    // Every window hears the same notice, and one is enough.
    if (!isFromServer(event) || !notice.success || shown.has(notice.data.id)) return;
    const { id, title, body, taskId } = notice.data;
    shown.add(id);
    if (shown.size > REMEMBERED_NOTICES) shown.delete([...shown][0] ?? '');
    const notification = new Notification({ title, body });
    notification.on('click', () => {
      if (!mainWindow) {
        openMainWindow(origin, taskId ? `/tasks/${encodeURIComponent(taskId)}` : '/');
        return;
      }
      mainWindow.show();
      if (taskId) mainWindow.webContents.send(CHANNELS.notificationClick, taskId);
    });
    if (!headless) notification.show();
  });
  ipcMain.on(CHANNELS.waitingCount, (event, given: unknown) => {
    const count = waitingCountSchema.safeParse(given);
    if (isFromServer(event) && count.success) app.setBadgeCount(count.data);
  });
}

function start(): void {
  const origin = serverOrigin(process.env);
  if (icon && !headless) app.dock?.setIcon(icon);
  session.defaultSession.setPermissionRequestHandler((_contents, permission, answer, { requestingUrl }) => answer(ALLOWED_PERMISSIONS.has(permission) && isOfServer(requestingUrl, origin)));
  session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) => ALLOWED_PERMISSIONS.has(permission) && isOfServer(requestingOrigin, origin));
  app.on('web-contents-created', (_event, contents) => protect(contents, origin));
  app.on('browser-window-created', (_event, window) => window.on('page-title-updated', (event) => event.preventDefault()));
  answerThePage(origin);
  openMainWindow(origin);
  app.on('activate', () => {
    if (!mainWindow) openMainWindow(origin);
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app
  .whenReady()
  .then(start)
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (headless) console.error(`Hatstand could not start: ${message}`);
    else dialog.showErrorBox('Hatstand could not start', message);
    app.exit(1);
  });
