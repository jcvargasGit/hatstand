import { ChevronDown, ChevronRight, ListTree } from 'lucide-react';
import { useState } from 'react';
import { toggleInView } from '../lib/fold-in-view';
import type { MenuPoint } from '../lib/task-flag';
import type { EpicBranch, TodayItem } from '../lib/today';
import { TaskTreeRow } from './TaskTreeRow';

type EpicListProps = {
  client: string;
  epics: EpicBranch[];
  closedEpics: EpicBranch[];
  open: boolean;
  /** Shows everything unfolded, while the sidebar is filtered. */
  forceOpen: boolean;
  /** The epics whose subtasks are shown, by id. */
  unfolded: string[];
  selectedTaskId: string | null;
  onToggle: () => void;
  onToggleEpic: (epicId: string) => void;
  onSelect: (item: TodayItem) => void;
  onMenu: (item: TodayItem, at: MenuPoint) => void;
  onAddSubtask: (item: TodayItem) => void;
};

/** The epics of a client in the sidebar, each with all its subtasks, open and closed. */
export function EpicList({ client, epics, closedEpics, open, forceOpen, unfolded, selectedTaskId, onToggle, onToggleEpic, onSelect, onMenu, onAddSubtask }: EpicListProps) {
  const [showClosed, setShowClosed] = useState(false);
  const isOpen = forceOpen || open;
  const closedOpen = forceOpen || showClosed;
  const rows = (label: string, branches: EpicBranch[]) => (
    <div className="task-tree" role="group" aria-label={label}>
      {branches.map(({ item, subtasks }) => (
        <TaskTreeRow
          key={item.task.id}
          label={label}
          item={item}
          subtasks={subtasks}
          selectedTaskId={selectedTaskId}
          open={forceOpen || unfolded.includes(item.task.id)}
          onToggle={() => onToggleEpic(item.task.id)}
          onSelect={onSelect}
          onMenu={onMenu}
          onAddSubtask={onAddSubtask}
        />
      ))}
    </div>
  );
  return (
    <div className="tree-epic-section" data-fold-section>
      <button className="tree-menu-row tree-sticky-heading" aria-label={`Epics of ${client}`} aria-expanded={isOpen} title={isOpen ? 'Fold the epics' : 'Show the epics'} onClick={(event) => toggleInView(event, isOpen, onToggle)}>
        <ListTree size={14} />
        <span>Epics</span>
        {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {epics.length > 0 && <span className="board-count">{epics.length}</span>}
      </button>
      {isOpen && (
        <div className="tree-epics">
          {epics.length > 0 && rows(`${client} epics`, epics)}
          {epics.length === 0 && closedEpics.length === 0 && <p className="hint tree-epics-empty">No epics yet. The + on a task adds its first subtask and makes it an epic.</p>}
          {closedEpics.length > 0 && (
            <>
              <button className="tree-more" aria-expanded={closedOpen} onClick={() => setShowClosed(!showClosed)}>
                {closedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                Closed epics ({closedEpics.length})
              </button>
              {closedOpen && rows(`${client} closed epics`, closedEpics)}
            </>
          )}
        </div>
      )}
    </div>
  );
}
