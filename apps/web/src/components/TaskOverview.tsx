import { Check, ExternalLink, Pencil, SquareTerminal } from 'lucide-react';
import type { Account, Session, Task, TaskReview } from '@hatstand/contract/schemas';
import { finishedWork } from '@hatstand/contract/task-finish';
import { useAction } from '../hooks/useAction';
import { useEditorName } from '../hooks/useEditorName';
import { useTaskChanges } from '../hooks/useTaskChanges';
import { api } from '../lib/api';
import { checklistProgress } from '../lib/inbox';
import { guideLine, taskJourney } from '../lib/task-journey';
import { baseLabel } from '../lib/text';
import { isReadyToClose, taskStateText, type TodayItem } from '../lib/today';
import { BacklogPlanReview } from './BacklogPlanReview';
import { OpenInEditorButton } from './OpenInEditorButton';
import { TaskNotes } from './TaskNotes';
import { changeSummary, TaskChanges } from './TaskChanges';
import { TaskChecklist } from './TaskChecklist';
import { TaskOutputs } from './TaskOutputs';
import { TaskPullRequests } from './TaskPullRequests';
import { workRepositories } from '@hatstand/contract/work-repos';
import { useCan } from '../lib/platform/platform';

type TaskOverviewProps = {
  item: TodayItem;
  review?: TaskReview;
  notes: string;
  account?: Account;
  session?: Session;
  canStart: boolean;
  /** Whether the first session sends its opening prompt by itself. */
  autoSend: boolean;
  clientTasks?: Task[];
  onChanged: () => Promise<void>;
  onOpenTerminal: () => void;
};

export function TaskOverview({ item, review, notes, account, session, canStart, autoSend, clientTasks = [], onChanged, onOpenTerminal }: TaskOverviewProps) {
  const { task, company } = item;
  const { repos } = useTaskChanges(task.id, session?.state ?? 'none');
  const journey = taskJourney(item, repos.reduce((total, repo) => total + repo.commits, 0));
  const editor = useAction();
  const editorName = useEditorName();
  const canOpen = useCan('open-on-server');
  const hasCopies = task.isolated && task.worktrees.length > 0;
  const workRepos = workRepositories(company);
  const reading = workRepos.filter((project) => task.projectIds.includes(project.id) && !task.worktrees.some((worktree) => worktree.projectId === project.id));
  const showChangesFirst = hasCopies && journey.reviewing;
  const repoName = (projectId: string) => company.projects.find((project) => project.id === projectId)?.name ?? 'Repository';
  const hasPulls = (review?.pulls.length ?? 0) > 0 || Boolean(review?.error);
  const area = company.subdomains.find((item) => item.id === task.subdomainId);
  const guide = task.guide ? `${task.guide.name}: ${guideLine(task) ?? ''}` : null;
  const startHint = autoSend && !session
    ? 'Starting the first session opens the agent with this client’s context, and it starts working on the task at once.'
    : 'Starting a session opens the agent with this client’s context and a suggested prompt already written. Press Enter to send it, or change it first.';
  const hasCode = !task.backlogPlan && (workRepos.length > 0 || Boolean(company.rootDir));

  return (
    <div className="task-overview">
      <section className="overview-card overview-journey" aria-label="Where this task is">
        <ol className="journey-stages">
          {journey.stages.map((stage, index) => {
            const done = journey.doneStages.includes(index);
            return (
              <li key={stage} className={done ? 'is-done' : index === journey.stage ? 'is-current' : undefined} aria-current={index === journey.stage ? 'step' : undefined}>
                <span className="journey-dot">{done && <Check size={11} />}</span>
                {stage}
              </li>
            );
          })}
        </ol>
        <dl className="journey-facts">
          <div>
            <dt>Source</dt>
            <dd>{journey.kind}</dd>
          </div>
          {area && (
            <div>
              <dt>Area</dt>
              <dd>{area.name}</dd>
            </div>
          )}
          {task.source && (
            <div>
              <dt>Issue</dt>
              <dd>
                {task.source.url ? (
                  <a href={task.source.url} target="_blank" rel="noreferrer">
                    {task.source.key}
                  </a>
                ) : (
                  task.source.key
                )}
              </dd>
            </div>
          )}
          {task.priority !== 'none' && (
            <div>
              <dt>Priority</dt>
              <dd className="priority-text">{task.priority}</dd>
            </div>
          )}
          {guide && (
            <div>
              <dt>Guide</dt>
              <dd>
                {guide}
                {session && (
                  <button className="link-button" onClick={onOpenTerminal}>
                    Steps in the terminal
                  </button>
                )}
              </dd>
            </div>
          )}
          <div>
            <dt>Where it is</dt>
            <dd>{journey.now}</dd>
          </div>
          <div>
            <dt>Where it goes</dt>
            <dd>{journey.next}</dd>
          </div>
        </dl>
      </section>

      {task.backlogPlan && <BacklogPlanReview task={task} company={company} tasks={clientTasks} />}

      <section className="overview-card" aria-label="Notes">
        <div className="overview-head">
          <h3>Where it stands</h3>
          {canOpen && (
            <button className="quiet" disabled={editor.busy} onClick={() => void editor.run(async () => void (await api.openTaskNotesInEditor(task.id)))}>
              <Pencil size={14} />
              {editorName ? `Edit in ${editorName}` : 'Edit'}
            </button>
          )}
        </div>
        {isReadyToClose(item) && <p className="hint">{finishedWork(item) === 'merged' ? 'This work is in the main branch. Close the task when you are finished.' : 'The agent reports that nothing is left. Close the task, or reply to the agent.'}</p>}
        <TaskNotes notes={notes} empty="No notes yet. The agent keeps them current, with a short summary, what it did last and what is pending." />
      </section>

      <TaskOutputs taskId={task.id} />

      <section className="overview-card" aria-label="Checklist">
        <div className="overview-head">
          <h3>Checklist</h3>
          {task.checklist.length > 0 && <span className="hint">{checklistProgress(task)}</span>}
        </div>
        <TaskChecklist task={task} onChanged={onChanged} />
      </section>

      <section className="overview-card" aria-label="Session">
        <div className="overview-head">
          <h3>Session</h3>
          {session && (
            <button className="quiet" onClick={onOpenTerminal}>
              <SquareTerminal size={14} />
              Open terminal
            </button>
          )}
        </div>
        {session ? (
          <dl className="overview-list">
            <div>
              <dt>Agent</dt>
              <dd>
                {account?.name ?? 'An agent'} {account && `(${account.label})`}
              </dd>
            </div>
            <div>
              <dt>State</dt>
              <dd>{taskStateText({ ...item, pulls: [] })}</dd>
            </div>
            <div>
              <dt>Last activity</dt>
              <dd>{new Date(session.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
        ) : (
          <p className="hint">{canStart ? startHint : 'This client needs an area, a repository or a folder first.'}</p>
        )}
      </section>

      {hasCode && (
      <section className={`overview-card${showChangesFirst ? ' overview-changes-first' : ''}`} aria-label="Code">
        <div className="overview-head">
          <h3>{hasCopies ? 'What this task changes' : 'Code'}</h3>
          {canOpen && (hasCopies || !task.isolated) && (
            <button className="quiet" disabled={editor.busy} onClick={() => void editor.run(async () => void (await api.openTaskInEditor(task.id)))}>
              <ExternalLink size={14} />
              {editorName ? `Open in ${editorName}` : 'Open in editor'}
            </button>
          )}
        </div>
        {hasCopies && (
          <ul className="overview-repos">
            {task.worktrees.map((worktree) => {
              const report = repos.find((repo) => repo.projectId === worktree.projectId);
              return (
                <li key={worktree.projectId}>
                  <strong>{repoName(worktree.projectId)}</strong>
                  <span className="hint">
                    {worktree.branch}, from {baseLabel(worktree.base)}
                  </span>
                  <span className="hint">{report ? changeSummary(report) : 'No changes yet'}</span>
                  <OpenInEditorButton companyId={company.id} path={worktree.path} what={`the copy of ${repoName(worktree.projectId)}`} />
                </li>
              );
            })}
          </ul>
        )}
        {!hasCopies && <p className="hint">{task.isolated ? 'Nothing changed yet. When the agent needs to change a repository, it makes a copy on a new branch.' : 'This task works in the client’s shared folder.'}</p>}
        {task.isolated && reading.length > 0 && <p className="hint">Only reading: {reading.map((project) => project.name).join(', ')}</p>}
        {editor.error && <p className="error">{editor.error}</p>}
      </section>
      )}

      {!task.backlogPlan && (
        <section className="overview-card overview-wide" aria-label="Changes">
          <TaskChanges task={task} refreshKey={session?.state ?? 'none'} />
        </section>
      )}

      {hasPulls && (
        <section className="overview-card overview-wide" aria-label="Pull requests">
          <h3>Pull requests</h3>
          <TaskPullRequests task={task} review={review} onChanged={onChanged} onGiven={onOpenTerminal} />
        </section>
      )}
    </div>
  );
}
