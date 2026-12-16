// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskTree } from '../src/components/TaskTree';
import type { TodayItem } from '../src/lib/today';
import { companySchema, taskSchema } from '@hatstand/contract/schemas';

afterEach(cleanup);

const company = companySchema.parse({ id: 'acme', name: 'Acme', color: '#5BB8A6' });
const item = (id: string, playbookId?: string, name?: string): TodayItem => ({
  company,
  task: taskSchema.parse({
    id,
    companyId: 'acme',
    title: `Task ${id}`,
    status: 'todo',
    createdAt: 'x',
    updatedAt: 'x',
    ...(playbookId ? { guide: { playbookId, name, current: 0, promptPending: false, done: [], steps: [{ name: 'One', prompt: 'a' }] } } : {}),
  }),
});
const items = [item('a', 'rfc', 'Write an RFC'), item('b')];

const renderTree = (change: Partial<Parameters<typeof TaskTree>[0]> = {}) => {
  const props = { label: 'Acme open tasks', items, selectedTaskId: null, closed: [], onToggle: vi.fn(), onSelect: vi.fn(), onMenu: vi.fn(), onAddTask: vi.fn(), ...change };
  render(<TaskTree {...props} />);
  return props;
};

describe('the guides in the sidebar tree', () => {
  it('starts a task with the guide of the group, without folding it', async () => {
    const { onAddTask, onToggle } = renderTree();
    await userEvent.click(screen.getByRole('button', { name: 'New task with Write an RFC, in Acme open tasks' }));
    expect(onAddTask).toHaveBeenCalledWith('rfc');
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByText('Task a')).toBeTruthy();
  });

  it('starts a task with no guide from the tasks with no guide', async () => {
    const { onAddTask } = renderTree();
    await userEvent.click(screen.getByRole('button', { name: 'New task with no guide, in Acme open tasks' }));
    expect(onAddTask).toHaveBeenCalledWith('');
  });

  it('keeps the button of a folded guide', () => {
    renderTree({ closed: ['Acme open tasks:guide:rfc'] });
    expect(screen.queryByText('Task a')).toBeNull();
    expect(screen.getByRole('button', { name: 'New task with Write an RFC, in Acme open tasks' })).toBeTruthy();
  });

  it('orders the guides by name, or by their first task when asked', () => {
    const names = () => [...document.querySelectorAll('.task-tree-guide-name span:first-of-type')].map((name) => name.textContent);
    const mixed = [item('a'), item('b', 'rfc', 'Write an RFC'), item('c', 'bug', 'Fix a bug')];
    renderTree({ items: mixed });
    expect(names()).toEqual(['Fix a bug', 'Write an RFC', 'Not classified']);
    cleanup();
    renderTree({ items: mixed, guideOrder: 'first-task' });
    expect(names()).toEqual(['Not classified', 'Write an RFC', 'Fix a bug']);
  });

  it('has no button where tasks cannot be added', () => {
    renderTree({ onAddTask: undefined });
    expect(screen.queryByRole('button', { name: /New task/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Write an RFC/ }).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('an epic and its subtasks in the sidebar tree', () => {
  const guide = (playbookId: string, name: string) => ({ playbookId, name, current: 0, promptPending: false, done: [], steps: [{ name: 'One', prompt: 'a' }] });
  const taskOf = (id: string, change: Record<string, unknown> = {}) => taskSchema.parse({ id, number: Number(id.replace(/\D/g, '')) || undefined, companyId: 'acme', title: `Task ${id}`, status: 'todo', createdAt: 'x', updatedAt: 'x', ...change });
  const epicTask = taskOf('epic-1', { guide: guide('implement', 'Implement a task') });
  const first = taskOf('sub-2', { parentId: 'epic-1', guide: guide('rfc', 'Write an RFC') });
  const second = taskOf('sub-3', { parentId: 'epic-1', status: 'done', guide: guide('bug', 'Fix a bug') });
  const family: TodayItem[] = [
    { company, task: epicTask, subtasks: [first, second] },
    { company, task: first, epic: epicTask },
    { company, task: second, epic: epicTask },
  ];

  it('shows both subtasks under the epic, not under their own guides, with how many are closed', () => {
    renderTree({ items: family });
    const subtasks = within(screen.getByRole('group', { name: 'Subtasks of Task epic-1' }));
    expect(subtasks.getByText('Task sub-2')).toBeTruthy();
    expect(subtasks.getByText('Task sub-3')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Write an RFC in Acme open tasks' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Fix a bug in Acme open tasks' })).toBeNull();
    const epicGuide = within(screen.getByRole('group', { name: 'Implement a task in Acme open tasks' }));
    expect(epicGuide.getAllByText(/^Task /)).toHaveLength(3);
    expect(epicGuide.getByText('1/2')).toBeTruthy();
    expect(screen.queryByText(/subtask of/)).toBeNull();
  });

  it('counts the epic once in its guide, and keeps the button of that guide', () => {
    renderTree({ items: family });
    const name = screen.getByRole('button', { name: /^Implement a task/ });
    expect(name.textContent).toBe('Implement a task1');
    expect(screen.getByRole('button', { name: 'New task with Implement a task, in Acme open tasks' })).toBeTruthy();
  });

  it('folds the subtasks of an epic and keeps the epic', async () => {
    const { onToggle } = renderTree({ items: family });
    await userEvent.click(screen.getByRole('button', { name: 'Fold the subtasks of acme#1' }));
    expect(onToggle).toHaveBeenCalledWith('Acme open tasks:epic:epic-1');
    cleanup();
    renderTree({ items: family, closed: ['Acme open tasks:epic:epic-1'] });
    expect(screen.queryByText('Task sub-2')).toBeNull();
    expect(screen.getByText('Task epic-1')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show the subtasks of acme#1' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('opens a folded epic while the list is filtered', () => {
    renderTree({ items: family, closed: ['Acme open tasks:epic:epic-1'], forceOpen: true });
    expect(screen.getByText('Task sub-2')).toBeTruthy();
  });

  it('starts a subtask from the row of a task, and not from a subtask or where tasks cannot be added', async () => {
    const onAddSubtask = vi.fn();
    renderTree({ items: family, onAddSubtask });
    await userEvent.click(screen.getByRole('button', { name: 'New subtask of acme#1, in Acme open tasks' }));
    expect(onAddSubtask).toHaveBeenCalledWith(family[0]);
    expect(screen.queryByRole('button', { name: /New subtask of acme#2/ })).toBeNull();
    cleanup();
    renderTree({ items: family });
    expect(screen.queryByRole('button', { name: /New subtask/ })).toBeNull();
  });

  it('leaves a subtask under its own guide when its epic is not in the list, and names the epic', () => {
    renderTree({ items: [family[1] as TodayItem] });
    const ownGuide = within(screen.getByRole('group', { name: 'Write an RFC in Acme open tasks' }));
    expect(ownGuide.getByText('Task sub-2')).toBeTruthy();
    expect(ownGuide.getByTitle('Subtask of acme#1 Task epic-1').textContent).toBe('subtask of #1');
    expect(screen.queryByRole('group', { name: /^Subtasks of/ })).toBeNull();
  });
});
