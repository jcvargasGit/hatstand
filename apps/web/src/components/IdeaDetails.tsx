import { ArrowRight, X } from 'lucide-react';
import { useEffect } from 'react';
import type { Snapshot } from '@hatstand/contract/api';
import type { Task, TaskPatch } from '@hatstand/contract/schemas';
import { useAction } from '../hooks/useAction';
import { useEditedText } from '../hooks/useEditedText';
import { api } from '../lib/api';
import { changeTask } from '../lib/task-text';
import { ChangeClient } from './ChangeClient';
import { ImproveDescription } from './ImproveDescription';
import { MarkdownField } from './MarkdownField';
import { PrioritySelect } from './PrioritySelect';
import { TaskChecklist } from './TaskChecklist';
import { TaskReferenceCopy } from './TaskReferenceCopy';

type IdeaDetailsProps = {
  snapshot: Pick<Snapshot, 'companies' | 'sessions'>;
  task: Task;
  onClose: () => void;
  onChanged: () => Promise<void>;
  /** Opens the item in the form of a new task, to choose its guide, area and repositories first. */
  onMakeTask: () => void;
};

export function IdeaDetails({ snapshot, task, onClose, onChanged, onMakeTask }: IdeaDetailsProps) {
  const { error, busy, run } = useAction();
  const saving = useAction();
  const save = (texts: Pick<TaskPatch, 'title' | 'customTitle' | 'description'>) =>
    saving.run(async () => {
      await changeTask(task.id, texts);
      await onChanged();
    });
  const { text: title, change: changeTitle, commit: saveTitle } = useEditedText(task.title, async (text) => {
    if (text.trim()) await save({ title: text.trim(), customTitle: true });
  });
  const { text: description, change: changeDescription, commit: saveDescription } = useEditedText(task.description, (text) => save({ description: text }));

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const target = event.target as HTMLElement;
      if (target.matches('input, textarea, select') && !target.closest('.idea-details')) return;
      saveTitle();
      saveDescription();
      onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  });

  return (
    <aside className="idea-details" aria-label="Backlog item details">
      <div className="idea-details-head">
        <h3>Backlog item</h3>
        <TaskReferenceCopy task={task} />
        <button autoFocus className="quiet" aria-label="Close details" title="Close" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      <label>
        Title
        <input value={title} onChange={(event) => changeTitle(event.target.value)} onBlur={saveTitle} />
      </label>
      <div className="idea-details-field">
        <div className="description-field-head">
          <span>Details</span>
          <ImproveDescription
            request={{ key: task.id, companyId: task.companyId, title, description, subdomainId: task.subdomainId, projectIds: task.projectIds, accountId: task.accountId }}
            currentDescription={description}
            onAccept={(text) => {
              changeDescription(text);
              saveDescription();
            }}
          />
        </div>
        <MarkdownField label="Details" rows={8} value={description} placeholder="What you know so far." onChange={changeDescription} onCommit={saveDescription} />
      </div>
      <label>
        Priority
        <PrioritySelect
          value={task.priority}
          label="Priority"
          onChange={(priority) =>
            void run(async () => {
              await api.updateTask(task.id, { priority });
              await onChanged();
            })
          }
        />
      </label>
      <ChangeClient snapshot={snapshot} task={task} onChanged={onChanged} />
      <div className="idea-details-checklist">
        <h4>Checklist</h4>
        <TaskChecklist task={task} onChanged={onChanged} />
      </div>
      <button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await api.updateTask(task.id, { title: title.trim() || task.title, description });
            await onChanged();
            onMakeTask();
          })
        }
      >
        <ArrowRight size={14} />
        Make it a task
      </button>
      {(error || saving.error) && <p className="error">{error || saving.error}</p>}
    </aside>
  );
}
