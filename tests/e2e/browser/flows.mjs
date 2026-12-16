// The main flows of a person, in a browser with no Electron.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { SANDBOX, eventually, withHatstand } from './hatstand.mjs';

await withHatstand(
  'flows',
  async ({ openPage, call, url, userHome, stopServer, startServer }) => {
    const code = join(userHome, 'work');
    const repo = join(code, 'globex-api');
    mkdirSync(repo, { recursive: true });
    const git = (...args) => execFileSync('git', args, { cwd: repo, env: { ...process.env, HOME: userHome } });
    git('init', '-q', '-b', 'main');
    writeFileSync(join(repo, 'README.md'), '# API\n');
    git('add', '.');
    git('commit', '-q', '-m', 'Start');

    const page = await openPage();
    const taskTitled = async (title) => (await call('getSnapshot')).tasks.find((task) => task.title === title);
    const waitForTask = (title, isRight, what) => eventually(() => taskTitled(title), isRight, what);

    // 1. A client, with the assistant.
    await page.getByRole('button', { name: 'Add client' }).first().click();
    await page.getByLabel('Client or project name').fill('Globex');
    await page.getByRole('main').getByRole('button', { name: 'Add client' }).click();
    await page.locator('.wizard').waitFor();
    await eventually(() => new URL(page.url()).pathname, (path) => path === '/c/globex/settings', 'the assistant has an address');

    // 4. A repository, chosen among the folders of the server.
    await page.getByRole('button', { name: /Repositories/ }).first().click();
    await page.getByRole('radio', { name: /Use a folder I already have/ }).check();
    await page.getByRole('button', { name: 'Add repositories from a folder' }).click();
    const chooser = page.locator('.folder-chooser');
    await chooser.getByRole('button', { name: 'work', exact: true }).click();
    await chooser.getByText(code, { exact: true }).waitFor();
    await chooser.getByRole('button', { name: 'Choose this folder' }).click();
    await page.getByText('globex-api').first().waitFor();
    const globex = await eventually(async () => (await call('getSnapshot')).companies.find(({ id }) => id === 'globex'), (company) => company.projects.length === 1, 'the repository is added');

    // 2. A task: create, edit, archive and restore.
    await page.goto(`${url}/c/globex/new`);
    await page.getByLabel('Task title').fill('Pay faster');
    await page.getByRole('button', { name: 'Create task' }).click();
    await page.getByRole('heading', { name: 'Pay faster' }).waitFor();
    const task = await waitForTask('Pay faster', Boolean, 'the task is created');
    assert.equal(new URL(page.url()).pathname, `/c/globex/tasks/${task.id}`);
    await page.getByRole('button', { name: 'Rename task' }).click();
    await page.getByLabel('Task name').fill('Pay much faster');
    await page.getByLabel('Task name').press('Enter');
    await waitForTask('Pay much faster', Boolean, 'the task is renamed');
    await page.getByRole('button', { name: 'Archive', exact: true }).click();
    await waitForTask('Pay much faster', (saved) => saved.archivedAt, 'the task is archived');
    await page.getByRole('button', { name: 'Restore' }).click();
    await waitForTask('Pay much faster', (saved) => !saved.archivedAt, 'the task is restored');

    // 4. A change in the repository shows in the task.
    await call('updateTask', { taskId: task.id, patch: { isolated: false, projectIds: [globex.projects[0].id] } });
    writeFileSync(join(repo, 'pay.txt'), 'fast\n');
    await page.reload();
    await page.getByRole('button', { name: 'Show it' }).click();
    await page.getByRole('region', { name: 'Changes' }).getByText('pay.txt').first().waitFor();

    // 3. An idea that becomes a task.
    await page.goto(`${url}/c/globex/backlog`);
    await page.locator('textarea').first().fill('Refund in one click');
    await page.getByRole('button', { name: 'Add to backlog' }).click();
    await waitForTask('Refund in one click', (idea) => idea?.status === 'idea', 'the idea is in the backlog');
    const idea = await taskTitled('Refund in one click');
    await page.goto(`${url}/c/globex/new?idea=${idea.id}`);
    await page.getByRole('button', { name: 'Make it a task', exact: true }).click();
    await waitForTask('Refund in one click', (made) => made.status === 'todo', 'the idea is a task');

    // 5. A key, whose value never comes back.
    await page.goto(`${url}/c/globex/settings`);
    await page.getByRole('button', { name: /Keys and secrets/ }).first().click();
    await page.getByLabel('Key name').fill('API_KEY');
    await page.getByLabel('Key value').fill('made-up-value');
    await page.getByRole('button', { name: 'Add key' }).click();
    await eventually(() => call('listKeys', { companyId: 'globex' }), (keys) => keys.some(({ name }) => name === 'API_KEY'), 'the key is saved');
    await eventually(async () => (await page.content()).includes('made-up-value'), (isThere) => !isThere, 'the value leaves the page');

    // 6. A session: start, type, read and stop.
    await call('setAutoSendPrompt', { enabled: false });
    const sandboxTask = (await call('getSnapshot')).tasks.find(({ companyId }) => companyId === 'acme');
    await page.goto(`${url}/tasks/${sandboxTask.id}`);
    await page.getByRole('tab', { name: 'Terminal' }).click();
    await page.getByRole('button', { name: 'Start a session' }).click();
    const session = await eventually(async () => (await call('getSnapshot')).sessions[0], (found) => found?.draft === true, 'the prompt waits for the person');
    const output = async () => (await call('readSessionOutput', { sessionId: session.id })).text;
    const terminal = page.getByTestId('terminal');
    await terminal.click();
    await page.keyboard.press('Control+u');
    await page.keyboard.type('hello from the browser');
    await page.keyboard.press('Enter');
    await eventually(output, (text) => text.includes('fake claude heard: hello from the browser'), 'the agent hears what is typed');
    await eventually(() => terminal.innerText(), (text) => text.includes('fake claude heard'), 'the terminal shows the answer');

    // 7. The server stops while a note is written, and the session too. The note is saved when it returns.
    await page.getByRole('button', { name: 'Show agent work' }).click().catch(() => {});
    await page.getByRole('button', { name: 'Stop session' }).click();
    await page.getByRole('button', { name: 'Resume session' }).first().waitFor();
    await page.getByLabel('Task note').first().waitFor();
    await stopServer();
    await page.getByText('Connection lost. Trying again.').waitFor();
    await page.getByLabel('Task note').first().fill('Written with no server');
    await startServer();
    await eventually(() => call('readTaskNote', { taskId: sandboxTask.id }), (note) => note.includes('Written with no server'), 'the note is saved');

    // 8. By its address, reload and Back.
    await page.goto(`${url}/c/globex/tasks/${task.id}`);
    await page.reload();
    await page.getByRole('heading', { name: 'Pay much faster' }).waitFor();
    await page.goBack();
    await page.getByRole('heading', { name: sandboxTask.title }).waitFor();
  },
  SANDBOX,
);
