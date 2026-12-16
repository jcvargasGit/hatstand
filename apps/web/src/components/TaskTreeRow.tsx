import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { subtaskProgress } from '@hatstand/contract/subtasks';
import { formatTaskReference } from '@hatstand/contract/task-reference';
import type { MenuPoint } from '../lib/task-flag';
import { isFinished, type TodayItem } from '../lib/today';
import { TaskLink } from './TaskLink';

type TaskTreeRowProps = {
  /** The name of the tree, such as "Acme open tasks". */
  label: string;
  item: TodayItem;
  /** The subtasks of this task that are in the same list. */
  subtasks: TodayItem[];
  selectedTaskId: string | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (item: TodayItem) => void;
  onMenu: (item: TodayItem, at: MenuPoint) => void;
  onAddSubtask?: (item: TodayItem) => void;
};

/** A task of the tree. An epic shows how many of its subtasks are closed, and its subtasks one level below, which can be folded. */
export function TaskTreeRow({ label, item, subtasks, selectedTaskId, open, onToggle, onSelect, onMenu, onAddSubtask }: TaskTreeRowProps) {
  const { task } = item;
  const all = item.subtasks ?? [];
  /** The buttons of the row name the task by its reference, so only the row itself is found by the title. */
  const name = formatTaskReference(task) ?? task.id;
  const canAdd = onAddSubtask !== undefined && !task.parentId && !isFinished(task);
  const link = (entry: TodayItem, showEpic: boolean) => (
    <TaskLink item={entry} selected={entry.task.id === selectedTaskId} showEpic={showEpic} onSelect={() => onSelect(entry)} onMenu={(at) => onMenu(entry, at)} />
  );
  return (
    <div className="tree-row">
      <div className="tree-row-line" data-motion-key={`task:${task.id}`} data-motion-group={label}>
        {subtasks.length > 0 && (
          <button className="tree-epic-fold" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Show'} the subtasks of ${name}`} title={open ? 'Fold the subtasks' : 'Show the subtasks'} onClick={onToggle}>
            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
        )}
        {link(item, true)}
        {all.length > 0 && (
          <span className="tree-epic-progress" title="Subtasks closed, out of all of them">
            {subtaskProgress(all)}
          </span>
        )}
        {canAdd && (
          <button className="tree-add-task tree-add-subtask" aria-label={`New subtask of ${name}, in ${label}`} title="New subtask" onClick={() => onAddSubtask(item)}>
            <Plus size={13} />
          </button>
        )}
      </div>
      {open && subtasks.length > 0 && (
        <div className="tree-subtasks" role="group" aria-label={`Subtasks of ${task.title}`}>
          {subtasks.map((subtask) => (
            <div key={subtask.task.id} data-motion-key={`subtask:${subtask.task.id}`}>
              {link(subtask, false)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
