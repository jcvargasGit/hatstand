import { describe, expect, it } from 'vitest';
import { clientTree, groupToday, inkOn, isReadyToClose, nestSubtasks, nextWaiting, READY_TO_CLOSE, sharedSubdomain, taskStateText, todayItems, waitingByClient, waitingCount, type EpicBranch } from '../src/lib/today';
import type { Snapshot } from '@hatstand/contract/api';
import type { Company, Session, SessionState, Task } from '@hatstand/contract/schemas';
import { DEFAULT_FLAGS } from '@hatstand/contract/task-flags';

const company = (id: string): Company => ({
  id,
  name: id,
  color: '#112233',
  skipPermissions: false,
  origin: 'existing', hasCode: true, confirmedSteps: [],
  protectedPaths: [], links: [],
  subdomains: [],
  projects: [],
  context: {},
});

const task = (id: string, companyId: string, status: Task['status'] = 'doing'): Task => ({
  isolated: false, worktrees: [], checklist: [], priority: 'none', note: '', 
  id,
  companyId,
  title: id,
  description: '',
  projectIds: [],
  status,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
});

const created = (item: Task, createdAt: string): Task => ({ ...item, createdAt });

const session = (taskId: string, state: SessionState, startedAt = '2026-01-02'): Session => ({
  id: `00000000-0000-4000-8000-${taskId.padStart(12, '0')}`,
  taskId,
  companyId: 'a',
  accountId: 'x',
  cwd: '/',
  state,
  startedAt,
  updatedAt: startedAt,
});

const snapshot = (tasks: Task[], sessions: Session[]): Snapshot => ({
  companies: [company('a'), company('b')],
  accounts: { accounts: [] },
  tasks,
  sessions,
  reviews: {},
  todayLayout: 'list',
  guideNewTasks: true,
  guideUsage: {},
  autoSendPrompt: true,
  flags: DEFAULT_FLAGS,
  localKnowledge: [],
  localPlugin: [],
  starterInstructions: [],
  clientFolders: {},
});

const titles = (items: { task: Task }[]) => items.map((item) => item.task.title);

describe('waitingByClient', () => {
  const waiting = snapshot(
    [created(task('old-a', 'a'), '2026-01-01'), created(task('new-a', 'a'), '2026-01-03'), created(task('only-b', 'b'), '2026-01-02')],
    [session('old-a', 'needs-input'), session('new-a', 'idle'), session('only-b', 'idle')],
  );

  it('follows the order of the clients, with the newest first inside each one', () => {
    const groups = waitingByClient({ ...waiting, companies: [company('b'), company('a'), company('empty')] });
    expect(groups.map((group) => group.company.id)).toEqual(['b', 'a']);
    expect(groups.map((group) => titles(group.items))).toEqual([['only-b'], ['new-a', 'old-a']]);
  });

  it('leaves out archived clients', () => {
    const groups = waitingByClient({ ...waiting, companies: [company('a'), { ...company('b'), archivedAt: '2026-01-01' }] });
    expect(groups.map((group) => group.company.id)).toEqual(['a']);
  });

  it('moves to the next task in that same order, and wraps around', () => {
    const reordered = { ...waiting, companies: [company('b'), company('a')] };
    expect(nextWaiting(reordered, null)?.task.id).toBe('only-b');
    expect(nextWaiting(reordered, 'only-b')?.task.id).toBe('new-a');
    expect(nextWaiting(reordered, 'old-a')?.task.id).toBe('only-b');
    expect(nextWaiting(snapshot([], []), null)).toBeUndefined();
  });
});

describe('groupToday', () => {
  it('puts each task where it needs attention, newest first within each group', () => {
    const groups = groupToday(
      snapshot(
        [created(task('ask', 'a'), '2026-01-01'), created(task('idle', 'a'), '2026-01-02'), task('run', 'b'), created(task('paused', 'a'), '2026-01-01'), created(task('new', 'b', 'todo'), '2026-01-02')],
        [session('idle', 'idle'), session('ask', 'needs-input'), session('run', 'working'), session('paused', 'stopped')],
      ),
      null,
    );
    expect(titles(groups.waiting)).toEqual(['idle', 'ask']);
    expect(titles(groups.working)).toEqual(['run']);
    expect(titles(groups.next)).toEqual(['new', 'paused']);
  });

  it('keeps the order within a group when a task is updated', () => {
    const older = created(task('older', 'a'), '2026-01-01');
    const newer = created(task('newer', 'a'), '2026-01-02');
    const groups = groupToday(snapshot([{ ...older, updatedAt: '2026-03-01' }, { ...newer, status: 'todo' }], []), null);
    expect(titles(groups.next)).toEqual(['newer', 'older']);
  });

  it('hides finished tasks', () => {
    const groups = groupToday(snapshot([task('finished', 'a', 'done')], []), null);
    expect(titles(groups.next)).toEqual([]);
  });

  it('shows one client when one is chosen', () => {
    const groups = groupToday(snapshot([task('mine', 'a'), task('theirs', 'b')], []), 'a');
    expect(titles(groups.next)).toEqual(['mine']);
  });

  it('uses the latest session of a task', () => {
    const groups = groupToday(
      snapshot(
        [task('t', 'a')],
        [session('t', 'stopped', '2026-01-01'), { ...session('t', 'working', '2026-01-03'), id: crypto.randomUUID() }],
      ),
      null,
    );
    expect(titles(groups.working)).toEqual(['t']);
  });
});

describe('waitingCount', () => {
  it('counts only the sessions waiting in that client', () => {
    const data = snapshot([task('t', 'a')], [session('t', 'needs-input')]);
    expect(waitingCount(data, 'a')).toBe(1);
    expect(waitingCount(data, 'b')).toBe(0);
  });
});

describe('clientTree', () => {
  it('lists the newest task first, and keeps done and archived tasks apart', () => {
    const archived = { ...task('old', 'a'), archivedAt: '2026-01-03' };
    const tree = clientTree(
      snapshot([created(task('asking', 'a'), '2026-01-01'), created(task('later', 'a', 'todo'), '2026-01-02'), task('finished', 'a', 'done'), archived], [session('asking', 'needs-input')]),
    );
    expect(titles(tree[0]?.active ?? [])).toEqual(['later', 'asking']);
    expect(titles(tree[0]?.finished ?? []).sort()).toEqual(['finished', 'old']);
    expect(tree[1]?.active).toEqual([]);
  });

  describe('the order of the open tasks', () => {
    const tasks = [created(task('first', 'a'), '2026-01-01'), created(task('second', 'a'), '2026-01-02'), created(task('third', 'a'), '2026-01-03')];
    const order = (sessions: Session[], list = tasks) => titles(clientTree(snapshot(list, sessions))[0]?.active ?? []);
    const used = (taskId: string, lastUsedAt: string | undefined, updatedAt = '2026-01-01'): Session => ({ ...session(taskId, 'idle'), updatedAt, lastUsedAt });

    it('puts the task the person used last first', () => {
      expect(order([used('first', '2026-02-02'), used('second', '2026-02-01')])).toEqual(['first', 'second', 'third']);
    });

    it('does not move a task for what its agent does on its own', () => {
      expect(order([used('first', '2026-02-01', '2026-03-01'), used('second', '2026-02-02')])).toEqual(['second', 'first', 'third']);
    });

    it('uses the last change of an older session, and the creation of a task with none', () => {
      expect(order([used('first', undefined, '2026-02-01')])).toEqual(['first', 'third', 'second']);
    });

    it('does not move a task that is only edited', () => {
      expect(order([], tasks.map((item) => (item.id === 'first' ? { ...item, updatedAt: '2026-03-01' } : item)))).toEqual(['third', 'second', 'first']);
    });
  });

  it('finds a task by its number', () => {
    const tree = clientTree(snapshot([{ ...task('Fix login', 'a'), number: 7 }, { ...task('Gallery', 'a'), number: 8 }], []), '#7');
    expect(titles(tree[0]?.active ?? [])).toEqual(['Fix login']);
  });

  it('finds a task by its reference or its id, in the client it names', () => {
    const tasks = [{ ...task('Fix login', 'a'), number: 7 }, { ...task('Gallery', 'b'), number: 7 }];
    const found = (query: string) => clientTree(snapshot(tasks, []), query).flatMap((branch) => titles(branch.active));
    expect(found('b#7')).toEqual(['Gallery']);
    expect(found('#7')).toEqual(['Fix login', 'Gallery']);
    expect(found('Gallery')).toEqual(['Gallery']);
  });

  it('searches tasks in every state, and hides clients with no match', () => {
    const tree = clientTree(snapshot([task('Fix login', 'a', 'done'), task('Gallery', 'b')], []), 'login');
    expect(tree.map((branch) => branch.company.id)).toEqual(['a']);
    expect(titles(tree[0]?.finished ?? [])).toEqual(['Fix login']);
  });
});

describe('archived tasks', () => {
  it('leave today and the waiting count', () => {
    const archived = { ...task('old', 'a'), archivedAt: '2026-01-03' };
    const input = snapshot([archived], [session('old', 'needs-input')]);
    expect(groupToday(input, null).waiting).toEqual([]);
    expect(waitingCount(input, 'a')).toBe(0);
  });

  it('say what state they are in', () => {
    const item = { company: company('a') };
    expect(taskStateText({ ...item, task: { ...task('x', 'a'), archivedAt: 'now' } })).toBe('Archived');
    expect(taskStateText({ ...item, task: task('x', 'a', 'done') })).toBe('Done');
    expect(taskStateText({ ...item, task: task('x', 'a', 'todo') })).toBe('Not started');
    expect(taskStateText({ ...item, task: task('x', 'a'), session: session('x', 'idle') })).toBe('Your turn');
  });
});

describe('sharedSubdomain', () => {
  const projects = [
    { id: '1', name: 'one', path: '/1', subdomainId: 'uploads' },
    { id: '2', name: 'two', path: '/2', subdomainId: 'uploads' },
    { id: '3', name: 'three', path: '/3', subdomainId: 'labs' },
  ];
  it('names the subdomain only when every chosen repository shares it', () => {
    expect(sharedSubdomain({ ...company('a'), projects }, ['1', '2'])).toBe('uploads');
    expect(sharedSubdomain({ ...company('a'), projects }, ['1', '3'])).toBeUndefined();
    expect(sharedSubdomain({ ...company('a'), projects }, [])).toBeUndefined();
  });
});

describe('inkOn', () => {
  it('picks readable text for light and dark client colors', () => {
    expect(inkOn('#E8A33D')).toBe('#14171f');
    expect(inkOn('#ffffff')).toBe('#14171f');
    expect(inkOn('#0b1f4d')).toBe('#ffffff');
    expect(inkOn('#000000')).toBe('#ffffff');
  });
});

describe('epics and subtasks in the lists of the sidebar', () => {
  const subtask = (id: string, epicId: string, status: Task['status'] = 'doing'): Task => ({ ...task(id, 'a', status), parentId: epicId });

  const branchesOf = (tasks: Task[], query = '', sessions: Session[] = []) => {
    const [branch] = clientTree(snapshot(tasks, sessions), query);
    const named = (epics: EpicBranch[] = []) => epics.map(({ item, subtasks }) => [item.task.title, titles(subtasks)]);
    return { active: titles(branch?.active ?? []), finished: titles(branch?.finished ?? []), epics: named(branch?.epics), closedEpics: named(branch?.closedEpics) };
  };

  it('keeps epics apart from the tasks, and leaves their subtasks in both places', () => {
    expect(branchesOf([task('Epic', 'a'), subtask('One', 'Epic'), task('Alone', 'a')])).toEqual({ active: ['One', 'Alone'], finished: [], epics: [['Epic', ['One']]], closedEpics: [] });
  });

  it('gives an epic all its subtasks: closed, archived and of other guides, without the backlog items that name it', () => {
    const guide = (name: string): Task['guide'] => ({ playbookId: name, name, current: 0, promptPending: false, done: [], steps: [{ name: 'One', prompt: 'a' }] });
    const tasks = [{ ...task('Epic', 'a'), guide: guide('rfc') }, { ...subtask('Open', 'Epic'), guide: guide('bug') }, subtask('Closed', 'Epic', 'done'), { ...subtask('Archived', 'Epic'), archivedAt: '2026-01-05' }, subtask('Draft', 'Epic', 'idea')];
    const [epic] = clientTree(snapshot(tasks, []))[0]?.epics ?? [];
    expect(titles(epic?.subtasks ?? []).sort()).toEqual(['Archived', 'Closed', 'Open']);
    expect(epic?.item.subtasks).toHaveLength(3);
  });

  it('does not count a task as an epic for a backlog item', () => {
    expect(branchesOf([task('Plain', 'a'), subtask('Draft', 'Plain', 'idea')])).toMatchObject({ active: ['Plain'], epics: [] });
  });

  it('lists only the epics of each client', () => {
    const tree = clientTree(snapshot([task('Epic a', 'a'), subtask('One', 'Epic a'), task('Epic b', 'b'), { ...subtask('Two', 'Epic b'), companyId: 'b' }], []));
    expect(tree.map(({ epics }) => titles(epics.map(({ item }) => item)))).toEqual([['Epic a'], ['Epic b']]);
  });

  it('keeps an open subtask in the open tasks when its epic is closed, and names that epic', () => {
    const tasks = [task('Epic', 'a', 'done'), subtask('Still open', 'Epic')];
    expect(branchesOf(tasks)).toEqual({ active: ['Still open'], finished: [], epics: [], closedEpics: [['Epic', ['Still open']]] });
    expect(clientTree(snapshot(tasks, []))[0]?.active[0]?.epic?.title).toBe('Epic');
  });

  it('shows a subtask that matches the filter with its epic, and an epic that matches with all its subtasks', () => {
    const tasks = [task('Better backlog', 'a'), subtask('Search box', 'Better backlog'), subtask('Pull request links', 'Better backlog'), task('Gallery', 'a')];
    expect(branchesOf(tasks, 'search')).toMatchObject({ active: ['Search box'], epics: [['Better backlog', ['Search box']]] });
    const [, matched] = branchesOf(tasks, 'better').epics[0] ?? [];
    expect([...(matched ?? [])].sort()).toEqual(['Pull request links', 'Search box']);
    expect(branchesOf(tasks, 'better').active).toEqual([]);
    expect(clientTree(snapshot(tasks, []), 'better')).toHaveLength(1);
  });

  it('moves an epic up when one of its subtasks is used', () => {
    const tasks = [created(task('Old epic', 'a'), '2026-01-01'), subtask('One', 'Old epic'), created(task('New epic', 'a'), '2026-01-09'), subtask('Two', 'New epic')];
    const epics = (sessions: Session[]) => branchesOf(tasks, '', sessions).epics.map(([title]) => title);
    expect(epics([])).toEqual(['New epic', 'Old epic']);
    expect(epics([{ ...session('One', 'idle'), lastUsedAt: '2026-02-01' }])).toEqual(['Old epic', 'New epic']);
  });

  it('puts a subtask under its epic only when the epic is in the same list, as in Needs you', () => {
    const items = todayItems(snapshot([task('Epic', 'a'), subtask('One', 'Epic'), task('Alone', 'a')], []), 'a');
    const { top, under } = nestSubtasks(items);
    expect(titles(top).sort()).toEqual(['Alone', 'Epic']);
    expect(titles(under.get('Epic') ?? [])).toEqual(['One']);
    expect(nestSubtasks(items.filter((item) => item.task.id !== 'Epic')).top).toHaveLength(2);
  });
});

describe('an epic whose agent reports done', () => {
  const epic: Task = { ...task('Epic', 'a'), agentStatus: 'done' };
  const subtask = (status: Task['status']): Task => ({ ...task('Subtask', 'a', status), parentId: 'Epic' });
  const epicItem = (tasks: Task[]) => todayItems(snapshot(tasks, []), 'a').find((item) => item.task.id === 'Epic');

  it('is not ready to close while a subtask is open, and is ready once that subtask is done', () => {
    const open = epicItem([epic, subtask('doing')]);
    expect(open && isReadyToClose(open)).toBe(false);
    expect(open && taskStateText(open)).toBe('In progress');

    const closed = epicItem([epic, subtask('done')]);
    expect(closed && isReadyToClose(closed)).toBe(true);
    expect(closed && taskStateText(closed)).toBe(READY_TO_CLOSE);
  });

  it('is ready when its last open subtask is archived, and follows the usual rule with no subtasks', () => {
    const archived = epicItem([epic, { ...subtask('doing'), archivedAt: '2026-01-05' }]);
    expect(archived && isReadyToClose(archived)).toBe(true);
    const alone = epicItem([epic]);
    expect(alone && isReadyToClose(alone)).toBe(true);
    const notReported = epicItem([{ ...epic, agentStatus: undefined }, subtask('done')]);
    expect(notReported && isReadyToClose(notReported)).toBe(false);
  });
});
