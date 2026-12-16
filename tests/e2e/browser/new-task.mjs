// The New task form in a tab of its own.
import assert from 'node:assert/strict';
import { SANDBOX, eventually, withHatstand } from './hatstand.mjs';

await withHatstand(
  'new-task',
  async ({ openPage, call }) => {
    const page = await openPage({ path: '/c/acme/new' });
    const other = await page.context().newPage();
    await other.goto(new URL('/settings', page.url()).href);
    await page.getByLabel('Task title').fill('Written in a tab');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Open in new window' }).click()]);
    await tab.waitForURL(/\/new\/[0-9a-f-]{36}$/);
    assert.equal(await tab.getByLabel('Task title').inputValue(), 'Written in a tab');
    assert.equal(await page.getByLabel('Task title').count(), 0, 'the form leaves the first tab');

    await tab.getByLabel('Task title').fill('Finished in a tab');
    await eventually(() => tab.evaluate(() => performance.now()), (ms) => ms > 1500, 'the draft is saved');
    await tab.reload();
    assert.equal(await tab.getByLabel('Task title').inputValue(), 'Finished in a tab', 'a reload loses nothing');

    await Promise.all([tab.waitForEvent('close'), tab.getByRole('button', { name: 'Create task' }).click()]);
    await page.getByRole('heading', { name: 'Finished in a tab' }).waitFor();
    assert.match(new URL(page.url()).pathname, /^\/c\/acme\/tasks\//);
    assert.equal(new URL(other.url()).pathname, '/settings', 'another tab stays where it was');
    const made = (await call('getSnapshot')).tasks.filter(({ title }) => title === 'Finished in a tab');
    assert.equal(made.length, 1);
  },
  SANDBOX,
);
