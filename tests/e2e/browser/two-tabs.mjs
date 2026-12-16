// Two tabs of one browser, and what a person writes in one of them while the other, or the server, does something else.
import assert from 'node:assert/strict';
import { SANDBOX, eventually, withHatstand } from './hatstand.mjs';

await withHatstand(
  'two-tabs',
  async ({ openPage, call, stopServer, startServer, url }) => {
    const one = await openPage();
    const two = await one.context().newPage();
    const create = (title, more = {}) => call('createTask', { input: { companyId: 'acme', title, ...more } });
    const taskNow = async (id) => (await call('getSnapshot')).tasks.find((task) => task.id === id);
    const titled = async (title) => (await call('getSnapshot')).tasks.filter((task) => task.title === title);
    const lost = (page) => page.getByText('Connection lost. Trying again.');
    const settingsOf = async (page, task) => {
      await page.goto(`${url}/c/acme/tasks/${task.id}`);
      await page.getByRole('tab', { name: 'Task settings' }).click();
    };
    const description = (page) => page.getByRole('button', { name: 'Description', exact: true });
    const write = async (page, text) => {
      await description(page).click();
      await page.locator('.markdown-field .cm-content').fill(text);
    };
    const clickInAndOut = async (page) => {
      await description(page).click();
      await page.locator('.markdown-field .cm-content').press('Escape');
      await description(page).waitFor();
    };

    // A field that only got old never takes the place of the new text.
    const shared = await create('Shared', { description: 'The old text' });
    await settingsOf(one, shared);
    await settingsOf(two, shared);
    await write(one, 'The new text');
    await one.locator('.markdown-field .cm-content').press('Escape');
    await description(two).getByText('The new text').waitFor();
    await clickInAndOut(two);
    await two.waitForTimeout(500);
    assert.equal((await taskNow(shared.id)).description, 'The new text');

    // Closing the tab with text that is not saved asks first, and the text is still there.
    await write(two, 'Half a sentence');
    const asked = new Promise((done) => two.once('dialog', async (dialog) => {
      await dialog.dismiss();
      done(dialog.type());
    }));
    await two.evaluate(() => void setTimeout(() => location.reload(), 0));
    assert.equal(await asked, 'beforeunload');
    assert.equal(await two.locator('.markdown-field .cm-content').innerText(), 'Half a sentence');
    await two.locator('.markdown-field .cm-content').press('Escape');
    await eventually(() => taskNow(shared.id), (task) => task.description === 'Half a sentence', 'the text is saved');

    // Changing the client of a task moves the tab that did it, and not the one where something else is written.
    await call('createCompany', { name: 'Globex', color: '#3b82f6' });
    const mover = await create('Moves away');
    await two.goto(`${url}/c/acme/new`);
    await two.getByLabel('Title').fill('Written meanwhile');
    await settingsOf(one, mover);
    await one.locator('.client-change select').selectOption({ label: 'Globex' });
    await one.getByRole('button', { name: 'Move task' }).click();
    await one.waitForURL(`${url}/c/globex/tasks/${mover.id}`);
    assert.equal(new URL(two.url()).pathname, '/c/acme/new');
    await eventually(() => titled('Written meanwhile'), (found) => found.length === 1, 'the draft is in the backlog');

    // With no server, what is written shows again after leaving the screen, and is not undone later.
    await settingsOf(one, shared);
    await stopServer();
    await lost(one).waitFor();
    await write(one, 'Written with no server');
    await one.locator('.markdown-field .cm-content').press('Escape');
    await one.getByRole('tab', { name: 'Overview' }).click();
    await one.getByRole('tab', { name: 'Task settings' }).click();
    await description(one).getByText('Written with no server').waitFor();

    // Creating a task is refused then, and nothing is created when the server returns.
    await lost(two).waitFor();
    await two.getByRole('button', { name: 'Create and start session' }).click();
    await two.getByText('There is no connection with Hatstand, so nothing changed.').waitFor();
    await startServer();
    await lost(one).waitFor({ state: 'detached' });
    await lost(two).waitFor({ state: 'detached' });
    await eventually(() => taskNow(shared.id), (task) => task.description === 'Written with no server', 'the description is saved');
    await clickInAndOut(one);
    await one.waitForTimeout(500);
    assert.equal((await taskNow(shared.id)).description, 'Written with no server');
    assert.deepEqual((await titled('Written meanwhile')).map(({ status }) => status), ['idea']);
    assert.equal((await call('getSnapshot')).sessions.length, 0);

    // A browser that lost its access pairs again where it was, with what it had not saved, and so does its other tab.
    const before = new URL(one.url()).pathname;
    await stopServer();
    await lost(one).waitFor();
    await one.getByRole('button', { name: 'Rename task' }).click();
    await one.getByLabel('Task name').fill('Renamed before losing the access');
    await one.getByLabel('Task name').press('Enter');
    await startServer();
    const [device] = await call('listDevices');
    await one.evaluate(() => localStorage.setItem('hatstand.device-token', 'gone'));
    await call('removeDevice', { deviceId: device.id });
    await one.getByRole('heading', { name: 'Pair this device' }).waitFor();
    await two.getByRole('heading', { name: 'Pair this device' }).waitFor();
    const { code } = await call('createPairingCode');
    await one.getByLabel('Code').fill(code);
    await one.getByRole('button', { name: 'Pair this device' }).click();
    await eventually(() => taskNow(shared.id), (task) => task.title === 'Renamed before losing the access', 'the title is saved after pairing again');
    assert.equal(new URL(one.url()).pathname, before);
    await two.locator('.shell').waitFor();

    // The link that pairs, opened again where it is not needed, and one that was cut.
    await one.goto(`${url}/pair#AAAAA-BBBBB`);
    await one.locator('.shell').waitFor();
    assert.equal(one.url(), `${url}/`);
    assert.equal(await one.locator('.page-missing').count(), 0);
    const stranger = await (await one.context().browser().newContext()).newPage();
    await stranger.goto(`${url}/pair#%`);
    await stranger.getByRole('heading', { name: 'Pair this device' }).waitFor();
  },
  SANDBOX,
);
