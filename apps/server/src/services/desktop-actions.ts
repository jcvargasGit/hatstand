import type { HatstandApi } from '@hatstand/contract/api';
import { openClientWorkspace, openFileInEditor, openInEditor } from '../core/editor';
import type { EditorTarget } from '../core/editor-target';
import type { ServiceContext } from './context';
import { createDesktopTargets, webLink } from './desktop-targets';
import type { DesktopMethod } from './index';

/** How this computer shows things to the person. Electron answers with its own windows; the server with the commands of the system. */
export type DesktopPort = {
  /** Why nothing can be opened on this computer, or null when it can. */
  unavailable?(): string | null;
  /** Asks the person for a folder or a file. Null when they change their mind. */
  pick(title: string, kind: 'directory' | 'file'): Promise<string | null>;
  /** Opens a file or a folder with the app of the system. Fails with the reason. */
  openPath(path: string): Promise<void>;
  openLink(url: string): Promise<void>;
};

/** The methods that show a dialog or open something on the desktop. The targets choose what; the port opens it. */
export function createDesktopActions(ctx: ServiceContext, desktop: DesktopPort): Pick<HatstandApi, DesktopMethod> {
  const targets = createDesktopTargets(ctx);
  const { store, paths, tools } = ctx;

  const requireDesktop = () => {
    const reason = desktop.unavailable?.();
    if (reason) throw new Error(reason);
  };
  const openPath = async (path: string) => {
    requireDesktop();
    await desktop.openPath(path);
  };

  // The editor of the person when they have one, and the desktop's own app or file browser when they do not.
  const openFile = async (file: string) => {
    requireDesktop();
    const editor = openFileInEditor(file, tools.path);
    if (editor) return editor;
    await openPath(file);
    return 'your default app';
  };
  const openFolder = async (folder: string) => {
    requireDesktop();
    return openInEditor(folder, tools.path, openPath);
  };
  const openTarget = (target: EditorTarget) => (target.kind === 'file' ? openFile(target.path) : openFolder(target.path));

  return {
    pickDirectory: (title) => desktop.pick(title, 'directory'),
    pickFile: (title) => desktop.pick(title, 'file'),
    openClientFolder: async (companyId, folder) => openPath(targets.clientFolder(companyId, folder)),
    openTaskWorktree: async (taskId, projectId) => openPath(targets.taskCopy(taskId, projectId)),
    openLink: async (url) => {
      const link = webLink(url);
      requireDesktop();
      await desktop.openLink(link);
    },
    openClientInEditor: async (companyId) => {
      requireDesktop();
      store.ensureClientFolders(companyId);
      return openClientWorkspace(paths, store.readCompany(companyId), tools.path);
    },
    openInEditor: async (companyId, path) => {
      await openTarget(targets.inEditor(companyId, path));
    },
    openTaskInEditor: async (taskId) => openFolder(targets.taskFolder(taskId)),
    openClientFileInEditor: async (companyId, path) => openFile(targets.clientFile(companyId, path)),
    openTaskNotesInEditor: async (taskId) => openFile(targets.taskNotes(taskId)),
    openTaskOutputInEditor: async (taskId, name) => openFile(targets.taskOutput(taskId, name)),
    openTaskChangedFile: async (taskId, path) => openTarget(targets.taskChangedFile(taskId, path)),
    openAreaInEditor: async (companyId, areaId) => {
      await openFolder(targets.areaFolder(companyId, areaId));
    },
  };
}
