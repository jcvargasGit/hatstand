// Every page opens by its address, and Back and reload work.
import assert from 'node:assert/strict';
import { SANDBOX, eventually, withHatstand } from './hatstand.mjs';

await withHatstand(
  'addresses',
  async ({ openPage, call, url }) => {
    const { companies, tasks } = await call('getSnapshot');
    const [acme] = companies;
    await call('saveCompany', { company: { ...acme, subdomains: [{ id: 'billing', name: 'Billing' }] } });
    const [task] = tasks;
    await call('addIdeas', { companyId: 'acme', ideas: [{ title: 'Pay in two steps' }] });
    const idea = (await call('getSnapshot')).tasks.find(({ status }) => status === 'idea');
    const page = await openPage();
    const heading = (name) => page.getByRole('heading', { name }).first();
    const at = (path) => eventually(() => new URL(page.url()).pathname, (now) => now === path, `the address is ${path}`);

    const pages = [
      ['/', () => heading('Today')],
      ['/c/acme', () => heading('Acme')],
      [`/c/acme/tasks/${task.id}`, () => heading(task.title)],
      ['/backlog', () => heading('Backlog')],
      ['/c/acme/backlog', () => heading('Backlog')],
      ['/c/acme/closed', () => heading(/closed/i)],
      ['/c/acme/documents', () => heading('Documents')],
      ['/c/acme/settings', () => page.locator('.wizard')],
      ['/c/acme/areas', () => heading(/areas/i)],
      ['/c/acme/areas/billing', () => heading('Billing')],
      ['/new', () => page.getByLabel('Task title')],
      ['/c/acme/new?area=billing', () => page.getByLabel('Task title')],
      ['/new-client', () => heading('Add a client')],
      ['/settings', () => heading('Settings')],
    ];
    for (const [address, sign] of pages) {
      await page.goto(url + address);
      await sign().waitFor({ timeout: 10_000 }).catch(() => assert.fail(`${address} does not show its page`));
      assert.equal(page.url(), url + address);
      assert.ok(!/electron/i.test(await page.locator('body').innerText()), `${address} mentions Electron`);
    }

    // A short address becomes the full one, and a reload stays.
    await page.goto(`${url}/tasks/${task.id}`);
    await heading(task.title).waitFor();
    await at(`/c/acme/tasks/${task.id}`);
    await page.reload();
    await heading(task.title).waitFor();

    // Back goes through the pages, and saves what was being written.
    await page.getByRole('button', { name: 'Settings' }).last().click();
    await at('/settings');
    await page.goBack();
    await heading(task.title).waitFor();
    await page.getByRole('button', { name: 'Settings' }).last().click();
    await page.goBack();
    await page.goForward();
    await page.getByRole('button', { name: 'Today' }).first().click();
    await page.getByText(task.title).first().click();
    await heading(task.title).waitFor();
    await page.getByRole('button', { name: 'Rename task' }).click();
    await page.getByLabel('Task name').fill('Renamed, and then Back');
    await page.goBack();
    await eventually(async () => (await call('getSnapshot')).tasks.find(({ id }) => id === task.id).title, (title) => title === 'Renamed, and then Back', 'Back saves the title');

    // What no longer exists shows Today and says why.
    await page.goto(`${url}/c/acme/tasks/0b7f3a52-6c1d-4e0e-9f43-0a4b8f2f7c11`);
    await page.getByText('That task no longer exists.').waitFor();
    await at('/');
    await page.goto(`${url}/nothing/here`);
    await page.getByText('That page does not exist.').waitFor();

    // A task in the backlog opens the backlog, and a deleted one leaves no place to come back to.
    await page.goto(`${url}/tasks/${idea.id}`);
    await at('/c/acme/backlog');
    await page.goto(`${url}/c/acme`);
    await page.getByText('Renamed, and then Back').first().click();
    await at(`/c/acme/tasks/${task.id}`);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Delete task' }).click();
    await at('/c/acme');
    assert.equal(await page.getByText('That task no longer exists.').count(), 0);
  },
  SANDBOX,
);
