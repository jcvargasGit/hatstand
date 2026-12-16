import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { SearchResult } from '@hatstand/contract/api';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import { DocumentsPage } from './components/DocumentsPage';
import { ClientHubPage } from './components/ClientHubPage';
import { ClosedPage } from './components/ClosedPage';
import { AreaPage } from './components/AreaPage';
import { InboxPage } from './components/InboxPage';
import { NewClientForm } from './components/NewClientForm';
import { NewTaskPage } from './components/NewTaskPage';
import { SettingsPage } from './components/SettingsPage';
import { SetupWizard } from './components/SetupWizard';
import { Sidebar } from './components/Sidebar';
import { TaskPanel } from './components/TaskPanel';
import { TodayPage } from './components/TodayPage';
import { useShortcuts } from './hooks/useShortcuts';
import { useSidebarLayout } from './hooks/useSidebarLayout';
import { usePage } from './hooks/usePage';
import { useSnapshot } from './hooks/useSnapshot';
import { api } from './lib/api';
import { draftAddress, type Page } from './lib/navigation/page';
import { onNotificationClick, showWaitingCount } from './lib/platform/notifications';
import { can, newTaskShortcut, openDraftTab, openedHere } from './lib/platform/platform';
import { shortcutLabel } from './lib/shortcuts';
import { draftFromIdea, startDraft } from './lib/new-task-draft';
import { inkOn, NEUTRAL_TINT, ideaCount, nextWaiting } from './lib/today';
import { ClientTabs, type ClientTab } from './components/ClientTabs';

/** A page as the sidebar sees it: a task is open inside its client. */
export type View = Exclude<Page, { kind: 'task' }>;

const SECTION_VIEWS = new Set<View['kind']>(['today', 'setup', 'documents', 'closed', 'inbox', 'hub', 'area', 'new-task']);

function clientTabOf(view: View, hasTask: boolean): ClientTab | null {
  if (!('companyId' in view) || !view.companyId || view.kind === 'new-task') return null;
  if (view.kind === 'today') return hasTask ? null : 'tasks';
  if (view.kind === 'inbox') return 'inbox';
  if (view.kind === 'closed') return 'closed';
  if (view.kind === 'hub' || view.kind === 'area') return 'hub';
  if (view.kind === 'documents') return 'documents';
  return view.kind === 'setup' ? 'setup' : null;
}

function clientTabView(tab: ClientTab, companyId: string): View {
  if (tab === 'tasks') return { kind: 'today', companyId };
  return { kind: tab, companyId };
}

export function App() {
  const { snapshot, refresh } = useSnapshot();
  const layout = useSidebarLayout();
  const { page, missing, go, replace } = usePage(snapshot);
  const view: View = page.kind === 'task' ? { kind: 'today', companyId: page.companyId } : page;
  const taskId = page.kind === 'task' ? page.taskId : null;
  const [searching, setSearching] = useState(false);

  const task = snapshot?.tasks.find((item) => item.id === taskId);
  const viewCompanyId = 'companyId' in view ? view.companyId : null;
  const tintId = task ? task.companyId : viewCompanyId;
  const viewCompany = snapshot?.companies.find((item) => item.id === viewCompanyId);
  const viewArea = view.kind === 'area' ? viewCompany?.subdomains.find((item) => item.id === view.areaId) : undefined;
  const tint = snapshot?.companies.find((item) => item.id === tintId)?.color ?? NEUTRAL_TINT;

  const activeCount = snapshot?.companies.filter((company) => !company.archivedAt).length;

  const navigate: (next: View) => void = go;
  const openTask = (id: string, companyId: string | null) => go({ kind: 'task', companyId, taskId: id });
  /** After a form is saved, Back goes to what was before the form. */
  const openNewTask = (id: string, companyId: string) => replace({ kind: 'task', companyId, taskId: id });
  const openClientSettings = (companyId: string) => navigate({ kind: 'setup', companyId });

  const openNextWaiting = () => {
    const next = snapshot ? nextWaiting(snapshot, taskId) : undefined;
    if (next) openTask(next.task.id, next.company.id);
  };

  useShortcuts({
    k: () => setSearching((open) => !open),
    n: () => navigate({ kind: 'new-task', companyId: viewCompanyId }),
    ',': () => navigate({ kind: 'settings' }),
    j: openNextWaiting,
    i: () => navigate({ kind: 'inbox', companyId: viewCompanyId }),
  });

  const commands = useMemo<PaletteCommand[]>(
    () => [
      { id: 'new-task', title: 'New task', hint: newTaskShortcut(), run: () => navigate({ kind: 'new-task', companyId: viewCompanyId }) },
      { id: 'next-waiting', title: 'Next task waiting for you', hint: shortcutLabel('J'), run: openNextWaiting },
      { id: 'inbox', title: 'Open backlog', hint: shortcutLabel('I'), run: () => navigate({ kind: 'inbox', companyId: viewCompanyId }) },
      { id: 'today', title: 'Go to Today', run: () => navigate({ kind: 'today', companyId: null }) },
      { id: 'settings', title: 'Open settings', hint: shortcutLabel(','), run: () => navigate({ kind: 'settings' }) },
      { id: 'awake-sessions', title: 'Stay awake while a session is running', run: () => void api.setStayAwake('sessions') },
      { id: 'awake-always', title: 'Stay awake while Hatstand runs', run: () => void api.setStayAwake('always') },
      { id: 'awake-off', title: 'Turn off stay awake', run: () => void api.setStayAwake('off') },
      ...(snapshot?.companies.filter((company) => !company.archivedAt) ?? []).flatMap((company) => [
        { id: `inbox-${company.id}`, title: `Backlog for ${company.name}`, run: () => navigate({ kind: 'inbox', companyId: company.id }) },
        { id: `closed-${company.id}`, title: `Closed tasks of ${company.name}`, run: () => navigate({ kind: 'closed', companyId: company.id }) },
        { id: `hub-${company.id}`, title: `Areas of ${company.name}`, run: () => navigate({ kind: 'hub', companyId: company.id }) },
        { id: `documents-${company.id}`, title: `Documents for ${company.name}`, run: () => navigate({ kind: 'documents', companyId: company.id }) },
        { id: `setup-${company.id}`, title: `Settings for ${company.name}`, run: () => openClientSettings(company.id) },
      ]),
    ],
    [snapshot, viewCompanyId, taskId],
  );

  const openSearchResult = (result: SearchResult) => {
    if (result.kind === 'task') {
      if (snapshot?.tasks.find((item) => item.id === result.taskId)?.status === 'idea') navigate({ kind: 'inbox', companyId: result.companyId });
      else openTask(result.taskId, result.companyId);
    }
    if (result.kind === 'client') navigate({ kind: 'today', companyId: result.companyId });
    if (result.kind === 'file') navigate({ kind: 'documents', companyId: result.companyId, path: result.path });
    if (result.kind === 'repo') {
      if (can('open-on-server')) void api.openInEditor(result.companyId, result.path);
      else openClientSettings(result.companyId);
    }
  };

  useEffect(() => {
    if (activeCount === 0 && view.kind === 'today') replace({ kind: 'new-client' });
  }, [activeCount, view.kind]);

  useEffect(
    () =>
      window.hatstand.on('task-created', ({ taskId: createdId, companyId, draftId }) => {
        if (openedHere(draftId)) void refresh().then(() => openTask(createdId, companyId));
      }),
    [refresh],
  );

  useEffect(() => onNotificationClick((id) => openTask(id, null)), []);

  const waiting = snapshot?.sessions.filter((session) => session.state === 'needs-input').length ?? 0;
  useEffect(() => showWaitingCount(waiting), [waiting]);

  // A tab and its history need a name to tell them apart.
  useEffect(() => {
    document.title = task ? `${task.title} - Hatstand` : 'Hatstand';
  }, [task?.title]);

  if (!snapshot) return <main className="loading">Opening your clients</main>;

  const active = { ...snapshot, companies: snapshot.companies.filter((company) => !company.archivedAt) };
  const clientTab = clientTabOf(view, Boolean(task));
  const newTaskIdea = view.kind === 'new-task' ? snapshot.tasks.find((item) => item.id === view.ideaId && item.status === 'idea') : undefined;
  const leaveNewTask = () => {
    if (view.kind !== 'new-task') return;
    replace(view.ideaId ? { kind: 'inbox', companyId: view.companyId } : { kind: 'today', companyId: view.companyId });
  };

  return (
    <div className="shell" style={{ '--client': tint, '--ink-on-client': inkOn(tint) } as CSSProperties}>
      <Sidebar
        snapshot={active}
        view={view}
        selectedTaskId={task?.id ?? null}
        layout={layout}
        onNavigate={navigate}
        onSelectTask={(item) => openTask(item.task.id, item.company.id)}
        onOpenSearch={() => setSearching(true)}
        onChanged={refresh}
      />
      {searching && <CommandPalette snapshot={active} commands={commands} onResult={openSearchResult} onClose={() => setSearching(false)} />}
      {missing && <p className="page-missing" role="status">{missing}</p>}
      {SECTION_VIEWS.has(view.kind) && (
      <div className="client-view">
      {clientTab && viewCompany && (
        <ClientTabs
          company={viewCompany}
          active={clientTab}
          inboxCount={ideaCount(active, viewCompany.id)}
          onSelect={(tab) => navigate(clientTabView(tab, viewCompany.id))}
        />
      )}
      {view.kind === 'today' &&
        (task ? (
          <TaskPanel key={task.id} snapshot={snapshot} task={task} onChanged={refresh} onOpenClient={openClientSettings} onSentBack={(companyId) => replace({ kind: 'inbox', companyId })} />
        ) : (
          <TodayPage
            snapshot={active}
            companyId={view.companyId}
            onSelectTask={(id) => openTask(id, snapshot.tasks.find((item) => item.id === id)?.companyId ?? view.companyId)}
            onOpenClient={openClientSettings}
            onOpenInbox={(companyId) => navigate({ kind: 'inbox', companyId })}
            onOpenClosed={(companyId) => navigate({ kind: 'closed', companyId })}
            onNewTask={() => navigate({ kind: 'new-task', companyId: view.companyId })}
            onChanged={refresh}
          />
        ))}
      {view.kind === 'setup' && viewCompany && (
        <SetupWizard
          key={viewCompany.id}
          snapshot={snapshot}
          company={viewCompany}
          onChanged={refresh}
          onFinish={() => navigate({ kind: 'today', companyId: viewCompany.id })}
          onOpenArea={(areaId) => navigate({ kind: 'area', companyId: viewCompany.id, areaId })}
          onOpenTask={async (id) => {
            await refresh();
            openTask(id, viewCompany.id);
          }}
        />
      )}
      {view.kind === 'documents' && viewCompany && (
        <DocumentsPage
          key={viewCompany.id}
          snapshot={snapshot}
          company={viewCompany}
          initialPath={view.path}
          onShowFile={(path) => replace({ kind: 'documents', companyId: viewCompany.id, path })}
          onOpenClient={openClientSettings}
          onOpenTask={async (id) => {
            await refresh();
            openTask(id, viewCompany.id);
          }}
        />
      )}
      {view.kind === 'closed' && viewCompany && <ClosedPage key={viewCompany.id} snapshot={active} company={viewCompany} onOpenTask={(id) => openTask(id, viewCompany.id)} onChanged={refresh} />}
      {view.kind === 'hub' && viewCompany && <ClientHubPage key={viewCompany.id} snapshot={active} company={viewCompany} onChanged={refresh} onOpenArea={(areaId) => navigate({ kind: 'area', companyId: viewCompany.id, areaId })} />}
      {view.kind === 'area' && viewCompany && viewArea && (
        <AreaPage
          key={viewArea.id}
          snapshot={snapshot}
          company={viewCompany}
          area={viewArea}
          onChanged={refresh}
          onBack={() => navigate({ kind: 'hub', companyId: viewCompany.id })}
          onNewTask={() => navigate({ kind: 'new-task', companyId: viewCompany.id, areaId: viewArea.id })}
          onOpenTask={async (id) => {
            await refresh();
            openTask(id, viewCompany.id);
          }}
        />
      )}
      {view.kind === 'inbox' && (
        <InboxPage
          key={view.companyId ?? 'all'}
          snapshot={active}
          companyId={view.companyId}
          onOpenTask={openTask}
          onMakeTask={(ideaId, companyId) => navigate({ kind: 'new-task', companyId, ideaId })}
          onChanged={refresh}
        />
      )}
      {view.kind === 'new-task' && (
        <NewTaskPage
          key={`${view.companyId ?? 'any'}-${view.areaId ?? ''}-${view.ideaId ?? ''}-${view.playbookId ?? 'suggested'}-${view.parentId ?? ''}`}
          snapshot={active}
          initialDraft={newTaskIdea ? draftFromIdea(newTaskIdea, active) : startDraft(active, view.companyId ?? active.companies[0]?.id ?? '', view.areaId, view.playbookId, view.parentId)}
          onMoveToWindow={async (save) => {
            await openDraftTab(async () => api.openNewTaskWindow(await save()), draftAddress);
            leaveNewTask();
          }}
          onClose={leaveNewTask}
          onChanged={refresh}
          onCreated={async (id, companyId) => {
            await refresh();
            openNewTask(id, companyId);
          }}
        />
      )}
      </div>
      )}
      {view.kind === 'settings' && (
        <SettingsPage
          snapshot={snapshot}
          onChanged={refresh}
          onOpenClient={openClientSettings}
          onAddClient={() => navigate({ kind: 'new-client' })}
        />
      )}
      {view.kind === 'new-client' && (
        <NewClientForm
          isFirst={snapshot.companies.length === 0}
          usedColors={snapshot.companies.map((company) => company.color)}
          onCreated={async (companyId) => {
            await refresh();
            replace({ kind: 'setup', companyId });
          }}
        />
      )}
    </div>
  );
}
