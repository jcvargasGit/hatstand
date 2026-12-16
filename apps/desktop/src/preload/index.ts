import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { HatstandShell } from '@hatstand/contract/shell';
import { CHANNELS } from '../channels';

const shell: HatstandShell = {
  version: 1,
  notify: (notice) => ipcRenderer.send(CHANNELS.notify, notice),
  onNotificationClick(listener) {
    const wrapped = (_event: IpcRendererEvent, taskId: string) => listener(taskId);
    ipcRenderer.on(CHANNELS.notificationClick, wrapped);
    return () => ipcRenderer.removeListener(CHANNELS.notificationClick, wrapped);
  },
  setWaitingCount: (count) => ipcRenderer.send(CHANNELS.waitingCount, count),
};

contextBridge.exposeInMainWorld('hatstandShell', shell);
