// The address of each page. An address has the ids it needs, and never a title, a token or the path of a file.
import type { Snapshot } from '@hatstand/contract/api';

export type Page =
  | { kind: 'today'; companyId: string | null }
  | { kind: 'task'; companyId: string | null; taskId: string }
  | { kind: 'setup'; companyId: string }
  | { kind: 'documents'; companyId: string; path?: string }
  | { kind: 'closed'; companyId: string }
  | { kind: 'inbox'; companyId: string | null }
  | { kind: 'hub'; companyId: string }
  | { kind: 'area'; companyId: string; areaId: string }
  | { kind: 'settings' }
  | { kind: 'new-task'; companyId: string | null; areaId?: string; ideaId?: string; playbookId?: string; parentId?: string }
  | { kind: 'new-client' };

/** What Back and reload need and a copied address must not say. It goes in the history of this tab. */
export type PageState = { path?: string; playbookId?: string };

const TODAY: Page = { kind: 'today', companyId: null };
const LAST_PART = { setup: 'settings', documents: 'documents', closed: 'closed', hub: 'areas' } as const;

const ofClient = (companyId: string | null, ...rest: string[]) => `/${[...(companyId ? ['c', companyId] : []), ...rest].map(encodeURIComponent).join('/')}`;

function newTaskQuery({ areaId, parentId, ideaId }: Extract<Page, { kind: 'new-task' }>): string {
  const query = new URLSearchParams(Object.entries({ area: areaId, parent: parentId, idea: ideaId }).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return query.size > 0 ? `?${query}` : '';
}

export function addressOf(page: Page): string {
  if (page.kind === 'today') return ofClient(page.companyId);
  if (page.kind === 'task') return ofClient(page.companyId, 'tasks', page.taskId);
  if (page.kind === 'inbox') return ofClient(page.companyId, 'backlog');
  if (page.kind === 'area') return ofClient(page.companyId, 'areas', page.areaId);
  if (page.kind === 'new-task') return ofClient(page.companyId, 'new') + newTaskQuery(page);
  if (page.kind === 'settings' || page.kind === 'new-client') return `/${page.kind}`;
  return ofClient(page.companyId, LAST_PART[page.kind]);
}

export function stateOf(page: Page): PageState {
  if (page.kind === 'documents' && page.path) return { path: page.path };
  if (page.kind === 'new-task' && page.playbookId !== undefined) return { playbookId: page.playbookId };
  return {};
}

function parts(pathname: string): string[] | null {
  try {
    return pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
}

/** The page of an address, or null when no page has it. Whether the client or the task exist is for `resolvePage`. */
export function pageAt({ pathname, search }: { pathname: string; search: string }, state: PageState = {}): Page | null {
  const all = parts(pathname);
  if (!all) return null;
  const companyId = all[0] === 'c' ? (all[1] ?? null) : null;
  if (all[0] === 'c' && !companyId) return null;
  const [section, id, ...extra] = companyId ? all.slice(2) : all;
  if (extra.length > 0) return null;
  if (id !== undefined) {
    if (section === 'tasks') return { kind: 'task', companyId, taskId: id };
    return section === 'areas' && companyId ? { kind: 'area', companyId, areaId: id } : null;
  }
  if (section === undefined) return { kind: 'today', companyId };
  if (section === 'backlog') return { kind: 'inbox', companyId };
  if (section === 'new') {
    const query = new URLSearchParams(search);
    const given = { areaId: query.get('area'), parentId: query.get('parent'), ideaId: query.get('idea'), playbookId: state.playbookId };
    const known = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== null && value !== undefined));
    return { kind: 'new-task', companyId, ...known };
  }
  if (!companyId) return section === 'settings' || section === 'new-client' ? { kind: section } : null;
  if (section === 'documents') return { kind: 'documents', companyId, ...(state.path ? { path: state.path } : {}) };
  if (section === 'closed') return { kind: 'closed', companyId };
  if (section === 'settings') return { kind: 'setup', companyId };
  return section === 'areas' ? { kind: 'hub', companyId } : null;
}

/** The draft of a New task tab, such as /new/<draft>. */
export function draftAt(pathname: string): string | null {
  const all = parts(pathname);
  return all?.length === 2 && all[0] === 'new' ? (all[1] ?? null) : null;
}

export const draftAddress = (draftId: string) => `/new/${encodeURIComponent(draftId)}`;

type Known = Pick<Snapshot, 'companies' | 'tasks'>;

/** Where a page is now: a task goes with its client, or to the backlog. What no longer exists shows the nearest page that does, with the reason. */
export function resolvePage(page: Page | null, { companies, tasks }: Known): { page: Page; missing?: string } {
  if (!page) return { page: TODAY, missing: 'That page does not exist.' };
  if (page.kind === 'task') {
    const task = tasks.find(({ id }) => id === page.taskId);
    if (!task) return { page: TODAY, missing: 'That task no longer exists.' };
    if (task.status === 'idea') return { page: { kind: 'inbox', companyId: task.companyId } };
    return { page: task.companyId === page.companyId ? page : { ...page, companyId: task.companyId } };
  }
  if (!('companyId' in page) || page.companyId === null) return { page };
  const company = companies.find(({ id }) => id === page.companyId);
  if (!company) return { page: TODAY, missing: 'That client no longer exists.' };
  if (page.kind === 'area' && !company.subdomains.some(({ id }) => id === page.areaId)) return { page: { kind: 'hub', companyId: page.companyId }, missing: 'That area no longer exists.' };
  return { page };
}
