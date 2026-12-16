import type { Task } from '@hatstand/contract/schemas';
import { formatTaskReference } from '@hatstand/contract/task-reference';

export function TaskNumber({ task }: { task: Task }) {
  const reference = formatTaskReference(task);
  return reference === undefined ? null : <span className="task-number">{reference}</span>;
}
