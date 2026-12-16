import type { HatstandApi } from '@hatstand/contract/api';
import { openFileInEditor, openInEditor } from '../core/editor';
import type { EditorTarget } from '../core/editor-target';
import type { ServiceContext } from './context';
import { createDesktopTargets, webLink } from './desktop-targets';
import type { DesktopMethod } from './index';
import { importEnvFile } from './secrets';

/** How this computer shows things to the person. Electron answers with its own windows; the server with the commands of the system. */
export type DesktopPort = {
  /** Asks the person for a folder or a file. Null when they change their mind. */
  pick(title: string, kind: 'directory' | 'file'): Promise<string | null>;
  /** Opens a file or a folder with the app of the system. Fails with the reason. */
  openPath(path: string): Promise<void>;
  openLink(url: string): Promise<void>;
};

/** The methods that show a dialog or open something on the desktop. The targets choose what; the port opens it. */
export function createDesktopActions(ctx: ServiceContext, desktop: DesktopPort): Pick<HatstandApi, DesktopMethod> {
  const targets = createDesktopTargets(ctx);

  // The editor of the person when they have one, and the desktop's own app or file browser when they do not.
  const openFile = async (file: string) => {
    const editor = openFileInEditor(file, ctx.tools.path);
    if (editor) return editor;
    await desktop.openPath(file);
    return 'your default app';
  };
  const openFolder = (folder: string) => openInEditor(folder, ctx.tools.path, desktop.openPath);
  const openTarget = (target: EditorTarget) => (target.kind === 'file' ? openFile(target.path) : openFolder(target.path));

  return {
    pickDirectory: (title) => desktop.pick(title, 'directory'),
    pickFile: (title) => desktop.pick(title, 'file'),
    importEnvFile: async (companyId) => importEnvFile(ctx, companyId, await desktop.pick('Choose an env file to import', 'file')),
    openClientFolder: async (companyId, folder) => desktop.openPath(targets.clientFolder(companyId, folder)),
    openTaskWorktree: async (taskId, projectId) => desktop.openPath(targets.taskCopy(taskId, projectId)),
    openLink: async (url) => desktop.openLink(webLink(url)),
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
