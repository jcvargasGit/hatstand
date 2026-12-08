// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '../../src/shared/api';
import { companySchema, type Company } from '../../src/shared/schemas';

const api = vi.hoisted(() => ({ saveCompany: vi.fn(), detectEditor: vi.fn(async () => null) }));
vi.mock('../../src/renderer/src/lib/api', () => ({ api, errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)) }));
vi.mock('../../src/renderer/src/components/ClientFiles', () => ({ ClientFiles: () => null }));
vi.mock('../../src/renderer/src/components/MarkdownField', () => ({ MarkdownField: () => null }));

import { AreaPage } from '../../src/renderer/src/components/AreaPage';

const company = companySchema.parse({
  id: 'acme',
  name: 'Acme',
  color: '#112233',
  defaultAreaId: 'core',
  subdomains: [
    { id: 'core', name: 'Core', folder: 'core' },
    { id: 'gallery', name: 'Gallery', folder: 'gallery' },
  ],
});
const snapshot = { tasks: [] } as unknown as Snapshot;
const onChanged = vi.fn(async () => {});

async function openSettings(): Promise<HTMLInputElement> {
  const gallery = company.subdomains[1];
  if (!gallery) throw new Error('The area is missing.');
  render(<AreaPage snapshot={snapshot} company={company} area={gallery} onChanged={onChanged} onBack={() => {}} onNewTask={() => {}} onOpenTask={async () => {}} />);
  await userEvent.click(screen.getByRole('tab', { name: 'Settings' }));
  return screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
}

const rename = async (field: HTMLInputElement, name: string) => {
  await userEvent.clear(field);
  if (name) await userEvent.type(field, name);
  await userEvent.tab();
};

beforeEach(() => {
  api.saveCompany.mockReset();
  api.saveCompany.mockImplementation(async (next: Company) => next);
  onChanged.mockClear();
});
afterEach(cleanup);

describe('the name of an area', () => {
  it('says that the folder is renamed with the area', async () => {
    await openSettings();
    expect(screen.getByText(/Renaming the area renames that folder too/).textContent).toContain('areas/gallery');
  });

  it('saves the new name when the field is left, and refreshes the page', async () => {
    await rename(await openSettings(), ' Uploads ');
    expect(api.saveCompany).toHaveBeenCalledOnce();
    const saved = api.saveCompany.mock.calls[0]?.[0] as Company;
    expect(saved.subdomains.map((item) => item.name)).toEqual(['Core', 'Uploads']);
    expect(saved.subdomains[1]?.folder).toBe('gallery');
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it('shows why a rename was refused, and puts the saved name back', async () => {
    api.saveCompany.mockRejectedValue(new Error('Stop the sessions of Gallery before renaming it. Its folder is renamed too.'));
    const field = await openSettings();
    await rename(field, 'Uploads');
    expect(await screen.findByText('Stop the sessions of Gallery before renaming it. Its folder is renamed too.')).toBeTruthy();
    expect(field.value).toBe('Gallery');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('saves nothing when the name is the same or left empty', async () => {
    const field = await openSettings();
    await rename(field, '');
    expect(field.value).toBe('Gallery');
    await rename(field, 'Gallery');
    expect(api.saveCompany).not.toHaveBeenCalled();
  });
});
