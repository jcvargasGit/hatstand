import type { MethodName } from '@hatstand/contract/methods/index';

export type Exists = {
  client(companyId: string): boolean;
  task(taskId: string): boolean;
  /** A session of a task, or a terminal where an agent signs in. */
  session(sessionId: string): boolean;
  guide(playbookId: string, of: { companyId?: string; taskId?: string }): boolean;
};

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** Says which client, task, session or guide of a call does not exist, or null when they all do. */
export function findMissing(method: MethodName, args: Record<string, unknown>, exists: Exists): string | null {
  // saveCompany replaces a whole client, so it names it inside.
  const companyId = method === 'saveCompany' ? (args.company as { id: string }).id : text(args.companyId);
  const taskId = text(args.taskId);
  const sessionId = text(args.sessionId);
  const playbookId = text(args.playbookId);
  if (companyId !== undefined && !exists.client(companyId)) return 'This client no longer exists.';
  if (taskId !== undefined && !exists.task(taskId)) return 'This task no longer exists.';
  if (sessionId !== undefined && !exists.session(sessionId)) return 'This session no longer exists.';
  if (playbookId !== undefined && !exists.guide(playbookId, { companyId, taskId })) return 'This guide no longer exists.';
  return null;
}
