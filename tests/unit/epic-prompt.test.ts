import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '../../src/main/agents/task-prompt';
import { companySchema, taskSchema, type Task } from '../../src/shared/schemas';

const company = companySchema.parse({ id: 'acme', name: 'Acme', color: '#5BB8A6' });
const task = (number: number, title: string, change: Record<string, unknown> = {}): Task =>
  taskSchema.parse({ id: `task-${number}`, number, companyId: 'acme', title, status: 'todo', createdAt: 'x', updatedAt: 'x', ...change });
const promptOf = (current: Task, family: { epic?: { task: Task; notesFile: string }; subtasks?: Task[] } = {}) =>
  buildSystemPrompt({ company, task: current, repositories: [], companyInstructions: '', knowledgeDirs: [], notesFile: `/tasks/${current.id}.md`, notes: '', ...family });

const epic = task(12, 'Better backlog');
const search = task(13, 'Search the backlog', { parentId: epic.id, status: 'doing' });
const links = task(14, 'Pull request links', { parentId: epic.id, status: 'done' });
const archived = task(15, 'Shorter CI', { parentId: epic.id, archivedAt: 'x' });

describe('what the agent of a subtask is told about its epic', () => {
  it('names the epic by title and reference, and where its notes are', () => {
    const prompt = promptOf(search, { epic: { task: epic, notesFile: '/tasks/task-12.md' } });
    expect(prompt).toContain('## Epic of this task');
    expect(prompt).toContain('This task is a subtask of the epic acme#12: Better backlog.');
    expect(prompt).toContain('Its notes file is /tasks/task-12.md.');
    expect(prompt).toContain('The notes file is /tasks/task-13.md.');
    expect(prompt).not.toContain('## Subtasks of this task');
  });
});

describe('what the agent of an epic is told about its subtasks', () => {
  it('lists each subtask with its reference and its status', () => {
    const prompt = promptOf(epic, { subtasks: [search, links, archived] });
    expect(prompt).toContain('## Subtasks of this task');
    expect(prompt).toContain('- acme#13: Search the backlog (in progress)');
    expect(prompt).toContain('- acme#14: Pull request links (done)');
    expect(prompt).toContain('- acme#15: Shorter CI (archived)');
    expect(prompt).not.toContain('## Epic of this task');
  });
});

describe('the prompt of a task with no epic and no subtasks', () => {
  it('says nothing about epics', () => {
    expect(promptOf(epic)).not.toMatch(/epic|[Ss]ubtask/);
    expect(promptOf(epic, { subtasks: [] })).not.toMatch(/epic|[Ss]ubtask/);
  });
});
