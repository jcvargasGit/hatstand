import { describe, expect, it } from 'vitest';
import { taskSchema, type Task } from '../../src/shared/schemas';
import {
  allowedEpics,
  canBeParent,
  cascadedSubtasks,
  cascadeWarning,
  epicOf,
  liveSubtaskRefusal,
  openSubtasksOf,
  PARENT_REFUSALS,
  parentRefusal,
  subtaskProgress,
  subtasksOf,
  withoutMissingParents,
} from '../../src/shared/subtasks';

const task = (id: string, change: Partial<Task> = {}): Task => taskSchema.parse({ id, companyId: 'acme', title: `Task ${id}`, status: 'todo', createdAt: 'x', updatedAt: 'x', ...change });

describe('which task can be the epic of another', () => {
  const epic = task('epic');
  const child = task('child');

  it('allows a task of the same client that is not a subtask', () => {
    expect(parentRefusal(child, epic, [epic, child])).toBeNull();
    expect(canBeParent(child, epic, [epic, child])).toBe(true);
  });

  it('a parent in another client is refused', () => {
    const elsewhere = task('elsewhere', { companyId: 'globex' });
    expect(parentRefusal(child, elsewhere, [child])).toBe('An epic and its subtasks belong to the same client.');
  });

  it('a task with a parent is refused as a parent', () => {
    const subtask = task('subtask', { parentId: 'epic' });
    expect(parentRefusal(child, subtask, [epic, subtask, child])).toBe('A subtask cannot be an epic. Subtasks go one level deep.');
  });

  it('a task with subtasks is refused a parent', () => {
    const other = task('other');
    const subtask = task('subtask', { parentId: 'epic' });
    expect(parentRefusal(epic, other, [epic, other, subtask])).toBe('A task with subtasks cannot be a subtask. Subtasks go one level deep.');
  });

  it('a task is refused as its own parent', () => {
    expect(parentRefusal(epic, epic, [epic])).toBe('A task cannot be its own epic.');
  });

  it('a backlog item is refused as an epic', () => {
    const idea = task('idea', { status: 'idea' });
    expect(parentRefusal(child, idea, [idea, child])).toBe('A backlog item cannot be an epic. Make it a task first.');
  });

  it('an epic that is gone is refused', () => {
    expect(parentRefusal(child, undefined, [child])).toBe(PARENT_REFUSALS.missing);
  });

  it('counts a backlog item as a subtask, so its epic cannot become a subtask', () => {
    const other = task('other');
    const draft = task('draft', { status: 'idea', parentId: 'epic' });
    expect(parentRefusal(epic, other, [epic, other, draft])).toBe(PARENT_REFUSALS.childHasSubtasks);
  });
});

describe('the epics offered for a task', () => {
  it('lists only what the rules allow, without closed tasks', () => {
    const epic = task('epic');
    const subtask = task('subtask', { parentId: 'epic' });
    const free = task('free');
    const done = task('done', { status: 'done' });
    const idea = task('idea', { status: 'idea' });
    const all = [epic, subtask, free, done, idea];
    expect(allowedEpics(free, all).map((item) => item.id)).toEqual(['epic']);
    expect(allowedEpics(subtask, all).map((item) => item.id)).toEqual(['epic', 'free']);
    expect(allowedEpics(epic, all)).toEqual([]);
  });

  it('keeps the epic a task has, even when it is closed', () => {
    const closed = task('closed', { status: 'done' });
    const subtask = task('subtask', { parentId: 'closed' });
    expect(allowedEpics(subtask, [closed, subtask]).map((item) => item.id)).toEqual(['closed']);
  });
});

describe('the subtasks of an epic', () => {
  const epic = task('epic');
  const open = task('open', { parentId: 'epic' });
  const done = task('done', { parentId: 'epic', status: 'done' });
  const archived = task('archived', { parentId: 'epic', archivedAt: 'x' });
  const draft = task('draft', { parentId: 'epic', status: 'idea' });
  const all = [epic, open, done, archived, draft, task('alone')];

  it('are the tasks that name it, and a backlog item is not one yet', () => {
    expect(subtasksOf('epic', all).map((item) => item.id)).toEqual(['open', 'done', 'archived']);
    expect(openSubtasksOf('epic', all).map((item) => item.id)).toEqual(['open']);
    expect(epicOf(open, all)?.id).toBe('epic');
    expect(epicOf(epic, all)).toBeUndefined();
  });

  it('count as closed when done or archived', () => {
    expect(subtaskProgress(subtasksOf('epic', all))).toBe('2/3');
    expect(subtaskProgress([open, done])).toBe('1/2');
  });

  it('follow their epic when it is deleted, closed or archived', () => {
    expect(cascadedSubtasks('delete', 'epic', all).map((item) => item.id)).toEqual(['open', 'done', 'archived']);
    expect(cascadedSubtasks('close', 'epic', all).map((item) => item.id)).toEqual(['open']);
    expect(cascadedSubtasks('archive', 'epic', all).map((item) => item.id)).toEqual(['open', 'done']);
  });
});

describe('a task whose epic is gone', () => {
  it('reads as a task with no epic, and the others keep theirs', () => {
    const epic = task('epic');
    const kept = task('kept', { parentId: 'epic' });
    const orphan = task('orphan', { parentId: 'deleted' });
    const [, first, second] = withoutMissingParents([epic, kept, orphan]);
    expect(first?.parentId).toBe('epic');
    expect(second?.parentId).toBeUndefined();
    expect(second?.title).toBe('Task orphan');
  });
});

describe('what the person is told before an epic takes its subtasks along', () => {
  it('says how many subtasks, and nothing when there are none', () => {
    expect(cascadeWarning('delete', 0)).toBeNull();
    expect(cascadeWarning('delete', 2)).toBe('This epic has 2 subtasks. They are deleted with it, with notes, session history and copies of the code. This cannot be undone.');
    expect(cascadeWarning('close', 1)).toBe('This epic has 1 subtask still open. It is marked done with it.');
    expect(cascadeWarning('archive', 3)).toBe('This epic has 3 subtasks. They are archived with it.');
  });

  it('names the subtask whose session is running', () => {
    expect(liveSubtaskRefusal('archive', { title: 'Search' })).toBe('The subtask "Search" has a running session. Stop it before you archive this epic.');
  });
});
