import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@hatstand/contract/api';
import { addressOf, draftAddress, draftAt, pageAt, resolvePage, stateOf, type Page } from '../src/lib/navigation/page';

const at = (address: string, state = {}) => pageAt(new URL(address, 'http://127.0.0.1:4317'), state);

const PAGES: [string, Page][] = [
  ['/', { kind: 'today', companyId: null }],
  ['/c/acme', { kind: 'today', companyId: 'acme' }],
  ['/c/acme/tasks/7', { kind: 'task', companyId: 'acme', taskId: '7' }],
  ['/tasks/7', { kind: 'task', companyId: null, taskId: '7' }],
  ['/backlog', { kind: 'inbox', companyId: null }],
  ['/c/acme/backlog', { kind: 'inbox', companyId: 'acme' }],
  ['/c/acme/closed', { kind: 'closed', companyId: 'acme' }],
  ['/c/acme/documents', { kind: 'documents', companyId: 'acme' }],
  ['/c/acme/settings', { kind: 'setup', companyId: 'acme' }],
  ['/c/acme/areas', { kind: 'hub', companyId: 'acme' }],
  ['/c/acme/areas/billing', { kind: 'area', companyId: 'acme', areaId: 'billing' }],
  ['/new', { kind: 'new-task', companyId: null }],
  ['/c/acme/new?area=billing', { kind: 'new-task', companyId: 'acme', areaId: 'billing' }],
  ['/c/acme/new?parent=7', { kind: 'new-task', companyId: 'acme', parentId: '7' }],
  ['/c/acme/new?idea=8', { kind: 'new-task', companyId: 'acme', ideaId: '8' }],
  ['/new-client', { kind: 'new-client' }],
  ['/settings', { kind: 'settings' }],
  ['/c/a%20b%2Fc', { kind: 'today', companyId: 'a b/c' }],
];

describe('the address of a page', () => {
  it.each(PAGES)('%s goes both ways', (address, page) => {
    expect(addressOf(page)).toBe(address);
    expect(at(address)).toEqual(page);
  });

  it.each(['/other', '/c', '/c/acme/other', '/c/acme/tasks/7/more', '/areas', '/c/%E0%A4%A'])('%s is no page', (address) => {
    expect(pageAt({ pathname: address, search: '' })).toBeNull();
  });

  it('keeps the open document and the chosen guide out of the address', () => {
    const document: Page = { kind: 'documents', companyId: 'acme', path: '/home/ana/notes.md' };
    expect(addressOf(document)).toBe('/c/acme/documents');
    expect(at(addressOf(document), stateOf(document))).toEqual(document);
    const form: Page = { kind: 'new-task', companyId: 'acme', playbookId: '' };
    expect(addressOf(form)).toBe('/c/acme/new');
    expect(at(addressOf(form), stateOf(form))).toEqual(form);
  });

  it('of a New task tab has its draft', () => {
    expect(draftAt(draftAddress('abc'))).toBe('abc');
    expect(draftAt('/new')).toBeNull();
    expect(draftAt('/c/acme/new')).toBeNull();
  });
});

describe('a page that moved or is gone', () => {
  const known = {
    companies: [{ id: 'acme', subdomains: [{ id: 'billing' }] }, { id: 'globex', subdomains: [] }],
    tasks: [
      { id: '7', companyId: 'globex', status: 'todo' },
      { id: '8', companyId: 'acme', status: 'idea' },
    ],
  } as unknown as Snapshot;

  it('a task goes where it is now', () => {
    expect(resolvePage({ kind: 'task', companyId: 'acme', taskId: '7' }, known)).toEqual({ page: { kind: 'task', companyId: 'globex', taskId: '7' } });
    expect(resolvePage({ kind: 'task', companyId: null, taskId: '8' }, known)).toEqual({ page: { kind: 'inbox', companyId: 'acme' } });
  });

  it('the page stays the same one when nothing changed', () => {
    const page: Page = { kind: 'task', companyId: 'globex', taskId: '7' };
    expect(resolvePage(page, known).page).toBe(page);
  });

  it('says why it shows another page', () => {
    expect(resolvePage(null, known)).toEqual({ page: { kind: 'today', companyId: null }, missing: 'That page does not exist.' });
    expect(resolvePage({ kind: 'task', companyId: 'acme', taskId: '9' }, known).missing).toBe('That task no longer exists.');
    expect(resolvePage({ kind: 'closed', companyId: 'gone' }, known).missing).toBe('That client no longer exists.');
    expect(resolvePage({ kind: 'area', companyId: 'acme', areaId: 'gone' }, known)).toEqual({ page: { kind: 'hub', companyId: 'acme' }, missing: 'That area no longer exists.' });
  });
});
