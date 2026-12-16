// The connection: what you write survives losing the server, also after leaving the screen.
import assert from 'node:assert/strict';
import { eventually, withHatstand } from './hatstand.mjs';

await withHatstand('connection', async ({ openPage, call, stopServer, startServer }) => {
  const page = await openPage();

  await page.getByRole('heading', { name: 'Add your first client' }).waitFor();
  await page.getByLabel('Client or project name').fill('Acme Studio');
  await page.getByRole('main').getByRole('button', { name: 'Add client' }).click();
  const [company] = await eventually(async () => (await call('getSnapshot')).companies, (companies) => companies.length === 1, 'the client made in the browser is saved');
  assert.equal(company.name, 'Acme Studio');

  const task = await call('createTask', { input: { companyId: company.id, title: 'Pay the invoices', description: 'First' } });
  const readTask = async () => (await call('getSnapshot')).tasks.find((item) => item.id === task.id);
  await page.getByText('Pay the invoices').first().click();
  await page.getByRole('heading', { name: 'Pay the invoices' }).waitFor();

  await stopServer();
  const line = page.getByText('Connection lost. Trying again.');
  await line.waitFor();
  await page.getByRole('heading', { name: 'Pay the invoices' }).waitFor();

  // A text waits, and the page says it.
  await page.getByRole('button', { name: 'Rename task' }).click();
  await page.getByLabel('Task name').fill('Pay the late invoices');
  await page.getByLabel('Task name').press('Enter');
  await page.getByText('What you wrote is kept on this page').waitFor();

  // Leaving the screen does not lose it.
  await page.getByRole('button', { name: 'Today' }).first().click();
  await page.getByRole('heading', { name: 'Pay the invoices' }).waitFor({ state: 'detached' });

  // A new task written with no server is in the backlog when it returns.
  await page.getByRole('button', { name: 'New task' }).first().click();
  await page.getByLabel('Title').fill('Written with no server');

  await startServer();
  await line.waitFor({ state: 'detached' });
  await eventually(readTask, (saved) => saved?.title === 'Pay the late invoices', 'the title written with no server is saved');
  await eventually(async () => (await call('getSnapshot')).tasks.filter((item) => item.title === 'Written with no server').length, (count) => count === 1, 'the draft is saved once');

  // Anything else is refused while there is no server, and is not sent later.
  await page.getByText('Pay the late invoices').first().click();
  await page.getByRole('heading', { name: 'Pay the late invoices' }).waitFor();
  await stopServer();
  await line.waitFor();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByText('There is no connection with Hatstand, so nothing changed.').waitFor();
  await startServer();
  await line.waitFor({ state: 'detached' });
  assert.equal((await readTask()).archivedAt, undefined);

  // Removing the device closes the page at once.
  const [device] = await call('listDevices');
  assert.equal(device.name, 'Test browser');
  await call('removeDevice', { deviceId: device.id });
  await page.getByRole('heading', { name: 'Pair this device' }).waitFor();
});
