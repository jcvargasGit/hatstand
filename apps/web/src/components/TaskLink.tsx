import { shownAreaName } from '@hatstand/contract/areas';
import { formatTaskReference } from '@hatstand/contract/task-reference';
import { taskTypeOf } from '@hatstand/contract/task-types';
import { ListTree } from 'lucide-react';
import type { MouseEvent } from 'react';
import type { MenuPoint } from '../lib/task-flag';
import { stepProgress, type TodayItem } from '../lib/today';
import { TaskNumber } from './TaskNumber';
import { TaskStateIcon } from './TaskStateIcon';
import { TaskTypeTag } from './TaskTypeTag';

type TaskLinkProps = {
  item: TodayItem;
  selected: boolean;
  showClient?: boolean;
  /** Names the epic of a subtask, for a row that is not shown under it. */
  showEpic?: boolean;
  onSelect: () => void;
  onMenu: (at: MenuPoint) => void;
};

export function TaskLink({ item, selected, showClient = false, showEpic = false, onSelect, onMenu }: TaskLinkProps) {
  const epic = showEpic ? item.epic : undefined;
  const detail = [showClient ? item.company.name : shownAreaName(item.company, item.task.subdomainId), stepProgress(item.task)].filter(Boolean).join(', ');
  const hasNumber = item.task.number !== undefined;
  const type = taskTypeOf(item.task, item.company);
  const flag = item.task.flag;
  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    const row = event.currentTarget.getBoundingClientRect();
    onMenu(fromKeyboard ? { x: row.left + 24, y: row.bottom } : { x: event.clientX, y: event.clientY });
  };
  return (
    <button className={flag ? 'tree-task is-flagged' : 'tree-task'} title={item.task.title} aria-current={selected ? 'true' : undefined} onClick={onSelect} onContextMenu={openMenu}>
      <span className="tree-task-mark">
        {flag && (
          <span className="tree-task-flag" role="img" aria-label={`Flagged ${flag}`}>
            {flag}
          </span>
        )}
        <TaskStateIcon item={item} size={flag ? 11 : 15} />
      </span>
      <span className="tree-task-text">
        <span className="tree-task-title">{item.task.title}</span>
        {(hasNumber || type || detail || epic) && (
          <small className="tree-task-meta" title={detail || undefined}>
            <TaskNumber task={item.task} />
            {type && <TaskTypeTag type={type} guideName={item.task.guide?.name} />}
            {detail && (
              <span className="tree-task-detail">
                <span>{detail}</span>
              </span>
            )}
            {epic && (
              <span className="tree-task-epic" title={`Subtask of ${[formatTaskReference(epic), epic.title].filter(Boolean).join(' ')}`}>
                <ListTree size={12} aria-hidden="true" />
                <span className="visually-hidden">subtask of </span>
                {epic.number === undefined ? epic.title : `#${epic.number}`}
              </span>
            )}
          </small>
        )}
        {item.session?.state === 'needs-input' && <small className="tree-task-ask">Needs your answer</small>}
      </span>
    </button>
  );
}
