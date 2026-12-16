import type { Task } from '@hatstand/contract/schemas';
import { allowedEpics } from '@hatstand/contract/subtasks';
import { formatTaskReference } from '@hatstand/contract/task-reference';

type EpicSelectProps = {
  task: Task;
  /** Every task Hatstand knows. Only those of the client of the task that the rules allow are offered. */
  tasks: Task[];
  /** An empty id removes the epic. */
  onChange: (parentId: string) => unknown;
};

/** The epic of a task: sets it, changes it or removes it. */
export function EpicSelect({ task, tasks, onChange }: EpicSelectProps) {
  const epics = allowedEpics(
    task,
    tasks.filter((item) => item.companyId === task.companyId),
  );
  if (epics.length === 0 && !task.parentId) return null;
  return (
    <label className="stacked-field">
      Epic
      <select value={task.parentId ?? ''} onChange={(event) => void onChange(event.target.value)}>
        <option value="">No epic</option>
        {epics.map((epic) => (
          <option key={epic.id} value={epic.id}>
            {[formatTaskReference(epic), epic.title].filter(Boolean).join(' ')}
          </option>
        ))}
      </select>
      <small className="hint">{task.parentId ? 'This task is shown under its epic in the sidebar.' : 'Makes this task a subtask, shown under its epic in the sidebar.'}</small>
    </label>
  );
}
