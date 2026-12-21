import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { toggleInView } from '../lib/fold-in-view';
import type { MenuPoint } from '../lib/task-flag';
import { groupByGuide, nestSubtasks, type GuideOrder, type TodayItem } from '../lib/today';
import { TaskTreeRow } from './TaskTreeRow';

type TaskTreeProps = {
  /** Names the tree, such as "Acme tasks", and keeps its folded guides apart from other trees. */
  label: string;
  items: TodayItem[];
  guideOrder?: GuideOrder;
  selectedTaskId: string | null;
  /** The guides and the epics folded away, by their key. */
  closed: string[];
  forceOpen?: boolean;
  onToggle: (key: string) => void;
  onSelect: (item: TodayItem) => void;
  onMenu: (item: TodayItem, at: MenuPoint) => void;
  /** Starts a task that follows the guide of a group. The guide is empty for the tasks with no guide. */
  onAddTask?: (playbookId: string) => void;
  /** Starts a subtask of a task of the tree. */
  onAddSubtask?: (item: TodayItem) => void;
};

/**
 * Tasks under the guide they follow: the one tree every list of tasks in the sidebar uses.
 * A subtask goes under its epic, whatever guide it follows, when the epic is in the same list.
 */
export function TaskTree({ label, items, guideOrder, selectedTaskId, closed, forceOpen = false, onToggle, onSelect, onMenu, onAddTask, onAddSubtask }: TaskTreeProps) {
  const { top, under } = nestSubtasks(items);
  return (
    <div className="task-tree" role="group" aria-label={label}>
      {groupByGuide(top, guideOrder).map((group) => {
        const key = `${label}:${group.key}`;
        const open = forceOpen || !closed.includes(key);
        const addLabel = group.playbookId ? `New task with ${group.name}` : 'New task with no guide';
        return (
          <div key={group.key} className="task-tree-guide" role="group" aria-label={`${group.name} in ${label}`} data-fold-section>
            <div className="task-tree-guide-line tree-sticky-heading" data-motion-key={`guide:${key}`} data-motion-sticky>
              <button className="task-tree-guide-name" aria-expanded={open} title={open ? 'Fold this guide' : 'Show the tasks of this guide'} onClick={(event) => toggleInView(event, open, () => onToggle(key))}>
                {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <span>{group.name}</span>
                <span className="task-tree-count">{group.items.length}</span>
              </button>
              {onAddTask && (
                <button className="tree-add-task" aria-label={`${addLabel}, in ${label}`} title={addLabel} onClick={() => onAddTask(group.playbookId)}>
                  <Plus size={13} />
                </button>
              )}
            </div>
            {open && (
              <div className="task-tree-guide-tasks">
                {group.items.map((item) => {
                  const epicKey = `${label}:epic:${item.task.id}`;
                  return (
                    <TaskTreeRow
                      key={item.task.id}
                      label={label}
                      item={item}
                      subtasks={under.get(item.task.id) ?? []}
                      selectedTaskId={selectedTaskId}
                      open={forceOpen || !closed.includes(epicKey)}
                      onToggle={() => onToggle(epicKey)}
                      onSelect={onSelect}
                      onMenu={onMenu}
                      onAddSubtask={onAddSubtask}
                    />
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
