import type { Task } from './schemas';

/**
 * Epics and subtasks: a task can name another task as its epic, one level deep.
 * The main process uses these rules when it saves, and the renderer when it offers a choice.
 */
type Linked = Pick<Task, 'id' | 'companyId' | 'parentId'>;
type Member = Linked & Pick<Task, 'status' | 'archivedAt'>;

export const PARENT_REFUSALS = {
  self: 'A task cannot be its own epic.',
  missing: 'This epic no longer exists.',
  otherClient: 'An epic and its subtasks belong to the same client.',
  backlogItem: 'A backlog item cannot be an epic. Make it a task first.',
  parentIsSubtask: 'A subtask cannot be an epic. Subtasks go one level deep.',
  childHasSubtasks: 'A task with subtasks cannot be a subtask. Subtasks go one level deep.',
} as const;

export const BACKLOG_REFUSAL = 'This task has subtasks, so it cannot go back to the backlog. Remove them from the epic first.';
export const CLIENT_REFUSAL = 'This task has subtasks, so it stays with its client. Remove them from the epic first.';

/** Every task that names this one as its epic, backlog items too. */
export const childrenOf = <T extends Linked>(epicId: string, tasks: T[]): T[] => tasks.filter((task) => task.parentId === epicId);

/** Why `parent` cannot be the epic of `child`, or null when it can. `tasks` are the tasks of the client of the child. */
export function parentRefusal(child: Linked, parent: Member | undefined, tasks: Linked[]): string | null {
  if (!parent) return PARENT_REFUSALS.missing;
  if (parent.id === child.id) return PARENT_REFUSALS.self;
  if (parent.companyId !== child.companyId) return PARENT_REFUSALS.otherClient;
  if (parent.status === 'idea') return PARENT_REFUSALS.backlogItem;
  if (parent.parentId) return PARENT_REFUSALS.parentIsSubtask;
  if (childrenOf(child.id, tasks).length > 0) return PARENT_REFUSALS.childHasSubtasks;
  return null;
}

export const canBeParent = (child: Linked, parent: Member | undefined, tasks: Linked[]): boolean => parentRefusal(child, parent, tasks) === null;

export const isClosed = (task: Pick<Task, 'status' | 'archivedAt'>): boolean => task.status === 'done' || task.archivedAt !== undefined;

/** The subtasks of an epic that are tasks. A backlog item counts once it becomes a task. */
export const subtasksOf = <T extends Member>(epicId: string, tasks: T[]): T[] => childrenOf(epicId, tasks).filter((task) => task.status !== 'idea');

export const openSubtasksOf = <T extends Member>(epicId: string, tasks: T[]): T[] => subtasksOf(epicId, tasks).filter((task) => !isClosed(task));

export const epicOf = <T extends Linked>(task: Linked, tasks: T[]): T | undefined => (task.parentId ? tasks.find((item) => item.id === task.parentId) : undefined);

/** The epics a task can be given: what the rules allow, without closed tasks other than the epic it has. */
export function allowedEpics<T extends Member>(task: Linked, tasks: T[]): T[] {
  return tasks.filter((candidate) => canBeParent(task, candidate, tasks) && (!isClosed(candidate) || candidate.id === task.parentId));
}

/** How far an epic is, such as "1/3": the subtasks closed, out of all of them. */
export function subtaskProgress(subtasks: Pick<Task, 'status' | 'archivedAt'>[]): string {
  return `${subtasks.filter(isClosed).length}/${subtasks.length}`;
}

/** A task whose epic is not among these tasks reads as a task with no epic. */
export function withoutMissingParents<T extends Linked>(tasks: T[]): T[] {
  const ids = new Set(tasks.map((task) => task.id));
  return tasks.map((task) => (task.parentId && (!ids.has(task.parentId) || task.parentId === task.id) ? { ...task, parentId: undefined } : task));
}

export type EpicAction = 'delete' | 'close' | 'archive';

const counted = (count: number) => (count === 1 ? '1 subtask' : `${count} subtasks`);

/** The subtasks an action on an epic also changes. */
export function cascadedSubtasks<T extends Member>(action: EpicAction, epicId: string, tasks: T[]): T[] {
  if (action === 'close') return openSubtasksOf(epicId, tasks);
  return subtasksOf(epicId, tasks).filter((task) => action === 'delete' || !task.archivedAt);
}

/** What the person is told before an action on an epic reaches its subtasks, or null when it reaches none. */
export function cascadeWarning(action: EpicAction, count: number): string | null {
  if (count === 0) return null;
  const they = count === 1 ? 'It is' : 'They are';
  if (action === 'delete') return `This epic has ${counted(count)}. ${they} deleted with it, with notes, session history and copies of the code. This cannot be undone.`;
  if (action === 'close') return `This epic has ${counted(count)} still open. ${they} marked done with it.`;
  return `This epic has ${counted(count)}. ${they} archived with it.`;
}

export const liveSubtaskRefusal = (action: EpicAction, subtask: Pick<Task, 'title'>): string =>
  `The subtask "${subtask.title}" has a running session. Stop it before you ${action} this epic.`;
