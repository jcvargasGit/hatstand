import { ChevronDown, ChevronRight, FileText, House, Inbox, Layers, ListChecks, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Sun } from 'lucide-react';
import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Snapshot } from '@hatstand/contract/api';
import type { Company } from '@hatstand/contract/schemas';
import type { View } from '../App';
import { useListMotion } from '../hooks/useListMotion';
import type { SidebarLayout } from '../hooks/useSidebarLayout';
import { useStayAwake } from '../hooks/useStayAwake';
import { api } from '../lib/api';
import { withFlag } from '@hatstand/contract/task-flags';
import { moveClient } from '../lib/client-order';
import { shortcutLabel } from '../lib/shortcuts';
import type { MenuPoint } from '../lib/task-flag';
import { clientTree, ideaCount, waitingByClient, waitingCount, type TodayItem } from '../lib/today';
import { ClientAvatar } from './ClientAvatar';
import { EpicList } from './EpicList';
import { ReleaseControl } from './ReleaseControl';
import { SidebarResizer } from './SidebarResizer';
import { ClientTreeBranch } from './ClientTreeBranch';
import { TaskFlagMenu } from './TaskFlagMenu';
import { TaskTree } from './TaskTree';

type SidebarProps = {
  snapshot: Snapshot;
  view: View;
  selectedTaskId: string | null;
  layout: SidebarLayout;
  onNavigate: (view: View) => void;
  onSelectTask: (item: TodayItem) => void;
  onOpenSearch: () => void;
  onChanged: () => Promise<void>;
};

type TreeMenuRowProps = {
  icon: ReactNode;
  label: string;
  client: string;
  count: number;
  current: boolean;
  onSelect: () => void;
};

function TreeMenuRow({ icon, label, client, count, current, onSelect }: TreeMenuRowProps) {
  return (
    <button className="tree-menu-row" aria-label={`${label} of ${client}`} aria-current={current ? 'page' : undefined} onClick={onSelect}>
      {icon}
      <span>{label}</span>
      {count > 0 && <span className="board-count">{count}</span>}
    </button>
  );
}

export function Sidebar({ snapshot, view, selectedTaskId, layout, onNavigate, onSelectTask, onOpenSearch, onChanged }: SidebarProps) {
  const [query, setQuery] = useState('');
  const [showFinished, setShowFinished] = useState<string[]>([]);
  const [closedGuides, setClosedGuides] = useState<string[]>([]);
  const [openEpics, setOpenEpics] = useState<string[]>([]);
  const [closedWaiting, setClosedWaiting] = useState<string[]>([]);
  const activeId = view.kind === 'today' && !selectedTaskId ? view.companyId : null;
  const todayActive = view.kind === 'today' && view.companyId === null && !selectedTaskId;
  const searching = query.trim() !== '';
  const waitingGroups = waitingByClient(snapshot);
  const waitingTotal = waitingGroups.reduce((total, group) => total + group.items.length, 0);
  const ideas = ideaCount(snapshot, null);

  const [flagMenu, setFlagMenu] = useState<{ taskId: string; at: MenuPoint } | null>(null);
  const flagTask = flagMenu ? snapshot.tasks.find((task) => task.id === flagMenu.taskId) : undefined;
  const openFlagMenu = (item: TodayItem, at: MenuPoint) => setFlagMenu({ taskId: item.task.id, at });
  const closeFlagMenu = useCallback(() => setFlagMenu(null), []);
  const setFlag = async (taskId: string, flag: string) => {
    await api.updateTask(taskId, { flag });
    await onChanged();
  };

  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  const toggleGuide = (key: string) => setClosedGuides((closed) => toggleIn(closed, key));
  const openClient = (company: Company) => onNavigate({ kind: 'today', companyId: company.id });
  const newTaskWithGuide = (company: Company) => (playbookId: string) => onNavigate({ kind: 'new-task', companyId: company.id, playbookId });
  /** The epic is left unfolded, so the new subtask is seen where it lands. */
  const newSubtask = (item: TodayItem) => {
    setOpenEpics((open) => [...new Set([...open, item.task.id])]);
    onNavigate({ kind: 'new-task', companyId: item.company.id, areaId: item.task.subdomainId, parentId: item.task.id });
  };
  const awake = useStayAwake().status?.active;
  const [dragging, setDragging] = useState<string | null>(null);
  const clientIds = snapshot.companies.map((company) => company.id);
  const dropOn = (target: string) => {
    if (dragging) void api.setClientOrder(moveClient(clientIds, dragging, target));
    setDragging(null);
  };
  const nudge = (id: string, offset: number) => {
    const target = clientIds[clientIds.indexOf(id) + offset];
    if (target) void api.setClientOrder(moveClient(clientIds, id, target));
  };

  const clientLists = useRef<HTMLDivElement>(null);
  /** What the person folds or filters changes at once. Only a change of the tasks is shown moving. */
  const foldedByHand = JSON.stringify([query, showFinished, closedGuides, openEpics, layout.closedClients, layout.closedEpics]);
  useListMotion(clientLists, foldedByHand, !layout.collapsed);

  if (layout.collapsed) {
    return (
      <nav className="sidebar is-collapsed" aria-label="Main">
        <button className="rail-button" aria-label="Show sidebar" title="Show sidebar" onClick={layout.toggleCollapsed}>
          <PanelLeftOpen size={18} />
        </button>
        <button className="rail-button" aria-label="Today" title="Today" onClick={() => onNavigate({ kind: 'today', companyId: null })}>
          <House size={18} />
        </button>
        <button className="rail-button" aria-label="Search everything" title={`Search everything ${shortcutLabel('K')}`} onClick={onOpenSearch}>
          <Search size={18} />
        </button>
        <button className="rail-button" aria-label="Backlog" title={`Backlog ${shortcutLabel('I')}`} onClick={() => onNavigate({ kind: 'inbox', companyId: null })}>
          <Inbox size={18} />
          {ideas > 0 && <span className="rail-count">{ideas}</span>}
        </button>
        {snapshot.companies.map((company) => {
          const count = waitingCount(snapshot, company.id);
          return (
            <button
              key={company.id}
              className="rail-button"
              aria-label={company.name}
              title={company.name}
              onClick={() => {
                layout.toggleCollapsed();
                layout.openClient(company.id);
                openClient(company);
              }}
            >
              <ClientAvatar company={company} size="small" />
              {count > 0 && <span className="rail-count">{count}</span>}
            </button>
          );
        })}
        <div className="sidebar-end">
          <button className="rail-button" aria-label="Settings" title="Settings" onClick={() => onNavigate({ kind: 'settings' })}>
            <Settings size={18} />
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav className="sidebar" aria-label="Main" style={{ '--sidebar-width': `${layout.width}px` } as CSSProperties}>
      <SidebarResizer width={layout.width} onResize={layout.setWidth} onReset={layout.resetWidth} />
      <div className="sidebar-top">
        <label className="sidebar-search">
          <Search size={15} />
          <input aria-label="Filter tasks" placeholder="Filter tasks" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button className="rail-button" aria-label="Hide sidebar" title="Hide sidebar" onClick={layout.toggleCollapsed}>
          <PanelLeftClose size={18} />
        </button>
      </div>
      <button className="new-task-button" aria-current={view.kind === 'new-task' ? 'page' : undefined} onClick={() => onNavigate({ kind: 'new-task', companyId: null })}>
        <Plus size={16} />
        New task
      </button>

      <div className="sidebar-scroll">
        <button className="nav-row" aria-current={todayActive ? 'page' : undefined} onClick={() => onNavigate({ kind: 'today', companyId: null })}>
          <House size={16} />
          <span className="nav-name">Today</span>
        </button>
        <button className="nav-row" onClick={onOpenSearch}>
          <Search size={16} />
          <span className="nav-name">Search everything</span>
          <kbd>{shortcutLabel('K')}</kbd>
        </button>
        <button className="nav-row" aria-current={view.kind === 'inbox' && view.companyId === null ? 'page' : undefined} onClick={() => onNavigate({ kind: 'inbox', companyId: null })}>
          <Inbox size={16} />
          <span className="nav-name">Backlog</span>
          {ideas > 0 && (
            <span className="nav-count" aria-label={`${ideas} in your backlog`}>
              {ideas}
            </span>
          )}
        </button>

        {!searching && waitingTotal > 0 && (
          <section aria-label="Needs you">
            <h2 className="nav-heading nav-heading-toggle">
              <button aria-expanded={!layout.needsYouHidden} title={layout.needsYouHidden ? 'Show this list' : 'Hide this list'} onClick={layout.toggleNeedsYou}>
                {layout.needsYouHidden ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                Needs you
                <span className="nav-count" aria-label={`${waitingTotal} waiting for you`}>
                  {waitingTotal}
                </span>
              </button>
            </h2>
            {!layout.needsYouHidden &&
              waitingGroups.map(({ company, items }) => (
                <ClientTreeBranch
                  key={company.id}
                  company={company}
                  label={`${company.name} waiting for you`}
                  open={!closedWaiting.includes(company.id)}
                  count={items.length}
                  countLabel={`${items.length} waiting for you`}
                  onToggle={() => setClosedWaiting((closed) => toggleIn(closed, company.id))}
                  onOpen={() => openClient(company)}
                >
                  <div className="tree-task-list">
                    <TaskTree label={`${company.name} needs you`} items={items} selectedTaskId={selectedTaskId} closed={closedGuides} onToggle={toggleGuide} onSelect={onSelectTask} onMenu={openFlagMenu} onAddTask={newTaskWithGuide(company)} onAddSubtask={newSubtask} />
                  </div>
                </ClientTreeBranch>
              ))}
          </section>
        )}

        <h2 className="nav-heading">Clients</h2>
        <div ref={clientLists} className="sidebar-clients">
        {clientTree(snapshot, query).map(({ company, active, finished, epics, closedEpics }) => {
          const isOpen = searching || !layout.closedClients.includes(company.id);
          const count = waitingCount(snapshot, company.id);
          const finishedOpen = searching || showFinished.includes(company.id);
          return (
            <ClientTreeBranch
              key={company.id}
              company={company}
              label={`${company.name} tasks`}
              open={isOpen}
              current={activeId === company.id && !isOpen}
              count={count}
              countLabel={`${count} waiting for you`}
              nameTitle="Drag to reorder, or press Alt with the up and down arrows"
              rowProps={{
                className: dragging === company.id ? 'is-dragging' : undefined,
                draggable: !searching,
                onDragStart: (event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  setDragging(company.id);
                },
                onDragEnd: () => setDragging(null),
                onDragOver: (event) => {
                  if (dragging) event.preventDefault();
                },
                onDrop: (event) => {
                  event.preventDefault();
                  dropOn(company.id);
                },
              }}
              actions={
                <>
                  <button className="tree-action" aria-label={`Documents for ${company.name}`} title="Documents" onClick={() => onNavigate({ kind: 'documents', companyId: company.id })}>
                    <FileText size={14} />
                  </button>
                  <button className="tree-action" aria-label={`Settings for ${company.name}`} title="Client settings" onClick={() => onNavigate({ kind: 'setup', companyId: company.id })}>
                    <Settings size={14} />
                  </button>
                </>
              }
              onToggle={() => layout.toggleClient(company.id)}
              onOpen={() => openClient(company)}
              onNameKeyDown={(event) => {
                if (!event.altKey || searching || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                event.preventDefault();
                nudge(company.id, event.key === 'ArrowUp' ? -1 : 1);
              }}
            >
              {!searching && (
                <>
                  <TreeMenuRow
                    icon={<Inbox size={14} />}
                    label="Backlog"
                    client={company.name}
                    count={ideaCount(snapshot, company.id)}
                    current={view.kind === 'inbox' && view.companyId === company.id}
                    onSelect={() => onNavigate({ kind: 'inbox', companyId: company.id })}
                  />
                  <TreeMenuRow
                    icon={<Layers size={14} />}
                    label="Areas"
                    client={company.name}
                    count={company.subdomains.length}
                    current={(view.kind === 'hub' || view.kind === 'area') && view.companyId === company.id}
                    onSelect={() => onNavigate({ kind: 'hub', companyId: company.id })}
                  />
                </>
              )}
              {(!searching || epics.length + closedEpics.length > 0) && (
                <EpicList
                  client={company.name}
                  epics={epics}
                  closedEpics={closedEpics}
                  open={!layout.closedEpics.includes(company.id)}
                  forceOpen={searching}
                  unfolded={openEpics}
                  selectedTaskId={selectedTaskId}
                  onToggle={() => layout.toggleEpics(company.id)}
                  onToggleEpic={(epicId) => setOpenEpics((open) => toggleIn(open, epicId))}
                  onSelect={onSelectTask}
                  onMenu={openFlagMenu}
                  onAddSubtask={newSubtask}
                />
              )}
              {!searching && (
                  <div className="tree-menu-line">
                    <TreeMenuRow
                      icon={<ListChecks size={14} />}
                      label="Tasks"
                      client={company.name}
                      count={active.length}
                      current={activeId === company.id}
                      onSelect={() => openClient(company)}
                    />
                    <button
                      className="tree-add-task"
                      aria-label={`New task for ${company.name}`}
                      title="New task"
                      onClick={() => onNavigate({ kind: 'new-task', companyId: company.id })}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
              )}
              <div className={searching ? undefined : 'tree-task-list'}>
              <TaskTree label={`${company.name} open tasks`} items={active} guideOrder="first-task" selectedTaskId={selectedTaskId} closed={closedGuides} forceOpen={searching} onToggle={toggleGuide} onSelect={onSelectTask} onMenu={openFlagMenu} onAddTask={newTaskWithGuide(company)} onAddSubtask={newSubtask} />
              {finished.length > 0 && (
                <>
                  <button
                    className="tree-more"
                    aria-expanded={finishedOpen}
                    onClick={() => setShowFinished(toggleIn(showFinished, company.id))}
                  >
                    {finishedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    Done and archived ({finished.length})
                  </button>
                  {finishedOpen && (
                    <TaskTree label={`${company.name} done and archived`} items={finished} guideOrder="first-task" selectedTaskId={selectedTaskId} closed={closedGuides} forceOpen={searching} onToggle={toggleGuide} onSelect={onSelectTask} onMenu={openFlagMenu} />
                  )}
                </>
              )}
              </div>
            </ClientTreeBranch>
          );
        })}
        </div>
        <button className="nav-row nav-add" aria-current={view.kind === 'new-client' ? 'page' : undefined} onClick={() => onNavigate({ kind: 'new-client' })}>
          <Plus size={16} />
          <span className="nav-name">Add client</span>
        </button>
      </div>

      <div className="sidebar-end">
        {awake && (
          <button className="nav-row nav-awake" onClick={() => onNavigate({ kind: 'settings' })}>
            <Sun size={16} />
            <span className="nav-name">Keeping the computer awake</span>
          </button>
        )}
        <ReleaseControl />
        <button className="nav-row" aria-current={view.kind === 'settings' ? 'page' : undefined} onClick={() => onNavigate({ kind: 'settings' })}>
          <Settings size={16} />
          <span className="nav-name">Settings</span>
        </button>
      </div>
      {flagMenu && flagTask && (
        <TaskFlagMenu task={flagTask} flags={snapshot.flags} at={flagMenu.at} onPick={(flag) => void setFlag(flagTask.id, flag)} onAdd={(flag) => void api.setFlags(withFlag(snapshot.flags, flag))} onClose={closeFlagMenu} />
      )}
    </nav>
  );
}
