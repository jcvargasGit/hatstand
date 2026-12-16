import { ArrowDown, ArrowRight, ArrowUp, GripVertical, PencilLine, Trash2, X } from 'lucide-react';
import { useRef, useState, type MouseEvent } from 'react';
import type { Task } from '@hatstand/contract/schemas';
import { useAction } from '../hooks/useAction';
import { api } from '../lib/api';
import { checklistProgress, firstLine, ideaTitleId } from '../lib/inbox';
import { ImproveDescription } from './ImproveDescription';
import { PrioritySelect } from './PrioritySelect';
import { TaskNumber } from './TaskNumber';

type IdeaRowProps = {
  task: Task;
  selected: boolean;
  onSelect: () => void;
  picked: boolean;
  onPick: (picked: boolean) => void;
  onChanged: () => Promise<void>;
  /** Opens the item in the form of a new task, to choose its guide, area and repositories first. */
  onMakeTask: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDragStart: () => void;
  onDropHere: () => void;
};

const keepRowClosed = (event: MouseEvent) => event.stopPropagation();

export function IdeaRow({ task, selected, onSelect, picked, onPick, onChanged, onMakeTask, onMoveUp, onMoveDown, onDragStart, onDropHere }: IdeaRowProps) {
  const [confirming, setConfirming] = useState(false);
  const [dragState, setDragState] = useState<'idle' | 'dragging' | 'over'>('idle');
  const row = useRef<HTMLTableRowElement>(null);
  const { error, busy, run } = useAction();
  const summary = firstLine(task.description);
  const progress = task.checklist.length > 0 ? checklistProgress(task) : null;

  return (
    <tr
      ref={row}
      className={`idea-row is-${dragState}${selected ? ' is-selected' : ''}`}
      onClick={onSelect}
      onDragOver={(event) => {
        event.preventDefault();
        if (dragState === 'idle') setDragState('over');
      }}
      onDragLeave={(event) => {
        if (dragState === 'over' && !event.currentTarget.contains(event.relatedTarget as Node | null)) setDragState('idle');
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragState('idle');
        onDropHere();
      }}
    >
      <td className="idea-col-pick" onClick={keepRowClosed}>
        <input type="checkbox" aria-label={`Select ${task.title}`} checked={picked} onChange={(event) => onPick(event.target.checked)} />
      </td>
      <td className="idea-col-order" onClick={keepRowClosed}>
        <div className="idea-order">
          <span
            className="idea-grip"
            draggable
            title="Drag to reorder"
            aria-hidden="true"
            onDragStart={(event) => {
              if (row.current) event.dataTransfer?.setDragImage(row.current, 12, 12);
              setDragState('dragging');
              onDragStart();
            }}
            onDragEnd={() => setDragState('idle')}
          >
            <GripVertical size={14} />
          </span>
          <button className="quiet" aria-label={`Move ${task.title} up`} title="Move up" disabled={!onMoveUp} onClick={onMoveUp}>
            <ArrowUp size={14} />
          </button>
          <button className="quiet" aria-label={`Move ${task.title} down`} title="Move down" disabled={!onMoveDown} onClick={onMoveDown}>
            <ArrowDown size={14} />
          </button>
        </div>
      </td>
      <td className="idea-col-title">
        <TaskNumber task={task} />
        <button id={ideaTitleId(task.id)} className="idea-toggle" aria-expanded={selected} title={task.title}>
          <span>{task.title}</span>
        </button>
        {task.draft && (
          <span className="draft-tag" title="A task you were writing. Hatstand saved it so nothing is lost.">
            Draft
          </span>
        )}
        {summary && <p className="idea-summary">{summary}</p>}
        {progress && <p className="idea-summary idea-summary-checklist">{progress}</p>}
        {error && <p className="error">{error}</p>}
      </td>
      <td className="idea-col-details">{summary}</td>
      <td className="idea-col-checklist">{progress}</td>
      <td className="idea-col-priority" onClick={keepRowClosed}>
        <PrioritySelect
          value={task.priority}
          label={`Priority of ${task.title}`}
          onChange={(priority) =>
            void run(async () => {
              await api.updateTask(task.id, { priority });
              await onChanged();
            })
          }
        />
      </td>
      <td className="idea-col-actions" onClick={keepRowClosed}>
        <div className="idea-actions">
          {confirming ? (
            <>
              <button
                className="danger"
                aria-label="Delete"
                title="Delete"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api.deleteTask(task.id);
                    await onChanged();
                  })
                }
              >
                <Trash2 size={14} />
                <span className="idea-action-label">Delete</span>
              </button>
              <button className="quiet" aria-label="Cancel" title="Cancel" onClick={() => setConfirming(false)}>
                <X size={14} />
                <span className="idea-action-label">Cancel</span>
              </button>
            </>
          ) : (
            <>
              <button
                className="quiet"
                aria-label={task.draft ? `Continue writing ${task.title}` : 'Make it a task'}
                title={task.draft ? 'Open this draft in the New task form, as you left it' : 'Make it a task'}
                disabled={busy}
                onClick={onMakeTask}
              >
                {task.draft ? <PencilLine size={14} /> : <ArrowRight size={14} />}
                <span className="idea-action-label">{task.draft ? 'Continue writing' : 'Make it a task'}</span>
              </button>
              <ImproveDescription
                compact
                request={{ key: `${task.id}-row`, companyId: task.companyId, title: task.title, description: task.description, subdomainId: task.subdomainId, projectIds: task.projectIds, accountId: task.accountId }}
                currentDescription={task.description}
                onAccept={(description) =>
                  void run(async () => {
                    await api.updateTask(task.id, { description });
                    await onChanged();
                  })
                }
              />
              <button className="quiet" aria-label={`Delete ${task.title}`} title="Delete" onClick={() => setConfirming(true)}>
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
