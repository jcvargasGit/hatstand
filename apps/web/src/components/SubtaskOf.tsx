import type { Task } from '@hatstand/contract/schemas';
import { TaskNumber } from './TaskNumber';

/** Says which epic a task being written will belong to. */
export function SubtaskOf({ epic }: { epic: Task }) {
  return (
    <p className="subtask-of" role="note" aria-label="Epic of this task">
      <span>Subtask of</span>
      <strong>
        <TaskNumber task={epic} />
        {epic.title}
      </strong>
      <small className="hint">It stays in the client of its epic, and is shown under it in the sidebar.</small>
    </p>
  );
}
