// What a window of the desktop adds to the web app. The web app works without it.
import { z } from 'zod';

export const DEFAULT_SERVER_URL = 'http://127.0.0.1:4317';

export const shellNoticeSchema = z.object({ id: z.string(), title: z.string(), body: z.string(), taskId: z.string().optional() });
export type ShellNotice = z.infer<typeof shellNoticeSchema>;

export const waitingCountSchema = z.number().int().min(0);

export type HatstandShell = {
  version: 1;
  notify(notice: ShellNotice): void;
  onNotificationClick(listener: (taskId: string) => void): () => void;
  /** How many sessions wait for an answer, for the icon of the app. */
  setWaitingCount(count: number): void;
};
