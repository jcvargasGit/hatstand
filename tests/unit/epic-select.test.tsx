// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EpicSelect } from '../../src/renderer/src/components/EpicSelect';
import { taskSchema, type Task } from '../../src/shared/schemas';

afterEach(cleanup);

const task = (number: number, title: string, change: Record<string, unknown> = {}): Task =>
  taskSchema.parse({ id: `task-${number}`, number, companyId: 'acme', title, status: 'todo', createdAt: 'x', updatedAt: 'x', ...change });

const epic = task(1, 'Better backlog');
const subtask = task(2, 'Search', { parentId: epic.id });
const free = task(3, 'Gallery');
const all = [epic, subtask, free, task(4, 'Closed', { status: 'done' }), task(5, 'Idea', { status: 'idea' }), task(6, 'Elsewhere', { companyId: 'globex' })];

const renderSelect = (current: Task, tasks = all) => {
  const onChange = vi.fn();
  render(<EpicSelect task={current} tasks={tasks} onChange={onChange} />);
  return onChange;
};
const options = () => within(screen.getByRole('combobox', { name: /^Epic/ })).getAllByRole<HTMLOptionElement>('option').map((option) => option.textContent);

describe('the Epic field of the task settings', () => {
  it('offers only the tasks the rules allow: same client, open, not a subtask, not a backlog item, not itself', () => {
    renderSelect(free);
    expect(options()).toEqual(['No epic', 'acme#1 Better backlog']);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^Epic/ }).value).toBe('');
  });

  it('sets the epic of a task', async () => {
    const onChange = renderSelect(free);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /^Epic/ }), 'acme#1 Better backlog');
    expect(onChange).toHaveBeenCalledWith('task-1');
  });

  it('shows the epic a subtask has, and removes or changes it', async () => {
    const onChange = renderSelect(subtask);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^Epic/ }).value).toBe('task-1');
    expect(options()).toEqual(['No epic', 'acme#1 Better backlog', 'acme#3 Gallery']);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /^Epic/ }), 'No epic');
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('is not shown for a task that has subtasks, which cannot be a subtask', () => {
    renderSelect(epic);
    expect(screen.queryByRole('combobox', { name: /^Epic/ })).toBeNull();
  });

  it('is not shown when no task can be the epic', () => {
    renderSelect(free, [free]);
    expect(screen.queryByRole('combobox', { name: /^Epic/ })).toBeNull();
  });
});
