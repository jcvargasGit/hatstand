import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp } from './app.mjs';
import { shortcut } from './platform.mjs';

const shots = process.env.HATSTAND_SHOTS;
const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-clients-')));
const home = join(root, 'home');
const fakeUserHome = join(root, 'user');
const gitConfig = join(fakeUserHome, '.gitconfig');
const bin = join(root, 'bin');
const launchLog = join(root, 'launch.log');
mkdirSync(fakeUserHome);
mkdirSync(bin);
writeFileSync(gitConfig, '[user]\n\tname = Personal\n\temail = me@personal.dev\n[alias]\n\tst = status\n');
const gitEnv = { ...process.env, HOME: fakeUserHome, GIT_CONFIG_GLOBAL: gitConfig };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: gitEnv }).trim();

const repo = join(fakeUserHome, 'clients', 'acme', 'api');
mkdirSync(repo, { recursive: true });
git(repo, 'init', '-q', '-b', 'main');
git(repo, 'commit', '-q', '--allow-empty', '-m', 'first');

writeFileSync(
  join(bin, 'claude'),
  `#!${process.execPath}
const fs = require('node:fs');
if (process.argv.includes('--version')) { console.log('1.0.0'); process.exit(0); }
if (process.argv.includes('auth')) { console.log(JSON.stringify({ loggedIn: true })); process.exit(0); }
if (process.argv[2] === '-p' && process.argv.includes('--tools')) {
  const input = fs.readFileSync(0, 'utf8');
  fs.writeFileSync(${JSON.stringify(join(root, 'chat.json'))}, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), input }));
  const related = /^### (\\S+) Primera tarea$/m.exec(input)?.[1];
  process.stdout.write(JSON.stringify({ type: 'result', is_error: false, result: JSON.stringify({ answer: 'Eso **ya está planeado**.', related: [related, '#9999'] }) }));
  process.exit(0);
}
if (process.argv[2] === '-p') {
  fs.writeFileSync(${JSON.stringify(join(root, 'suggestion.json'))}, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }));
  process.stdout.write(JSON.stringify({ type: 'result', is_error: false, result: JSON.stringify({ description: 'Mejor descripción **sugerida**' }) }));
  process.exit(0);
}
const promptAt = process.argv.indexOf('--append-system-prompt-file');
fs.appendFileSync(${JSON.stringify(launchLog)}, JSON.stringify({ cwd: process.cwd(), author: process.env.GIT_AUTHOR_EMAIL ?? null, prompt: promptAt > 0 ? fs.readFileSync(process.argv[promptAt + 1], 'utf8') : '' }) + '\\n');
process.stdout.write('fake agent ready\\r\\n');
process.stdin.setRawMode(true);
process.stdin.on('data', (data) => process.stdout.write(data.toString()));
`,
);
chmodSync(join(bin, 'claude'), 0o755);
const editorLog = join(root, 'editor.log');
writeFileSync(join(bin, 'code'), `#!/bin/sh\nprintf '%s\\n' "$@" >> "${editorLog}"\n`, { mode: 0o755 });

const app = await startApp({ home, path: `${bin}:/usr/bin:/bin`, viewport: { width: 1280, height: 860 }, env: { HOME: fakeUserHome, GIT_CONFIG_GLOBAL: gitConfig } });

try {
  const { page } = app;
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  const { invoke } = app;
  const shot = async (name) => {
    if (shots) await page.screenshot({ path: join(shots, `c-${name}.png`) });
  };
  const until = async (check, label) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (await check()) return;
      await page.waitForTimeout(250);
    }
    assert.fail(`Timed out waiting: ${label}`);
  };
  const noSidewaysOverflow = async (selector, label) => {
    const overflowing = await page.evaluate((target) => {
      const main = document.querySelector(target);
      if (!main) return ['missing'];
      const limit = main.getBoundingClientRect().right + 1;
      return [...main.querySelectorAll('*')].filter((element) => element.getBoundingClientRect().right > limit && !element.closest('pre, textarea')).map((element) => `${element.tagName}.${element.className}`).slice(0, 5);
    }, selector);
    assert.deepEqual(overflowing, [], `${label} goes past the edge.`);
    assert.equal(await page.evaluate((target) => { const main = document.querySelector(target); return main.scrollWidth > main.clientWidth + 1; }, selector), false, `${label} scrolls sideways.`);
  };

  const platform = await invoke('createCompany', 'Harbor Studio', '#8FA6F0');
  const acme = await invoke('createCompany', 'Acme', '#5BB8A6');
  await invoke('saveCompany', { ...acme, projects: [{ id: 'api', name: 'api', path: repo }] });
  await page.reload();
  page.on('pageerror', (error) => failures.push(error.message));
  await page.getByRole('button', { name: 'Search everything' }).first().waitFor();

  // Backlog: a sublist becomes the checklist of its parent, and it says what it will add.
  await page.getByRole('button', { name: 'Acme', exact: true }).waitFor();
  await page.keyboard.press(shortcut('i'));
  await page.getByRole('heading', { name: 'Backlog', exact: true }).waitFor();
  await page.locator(".inbox-capture select").selectOption(platform.id);
  await page.getByText('A new line alone adds details, not a task.').waitFor();
  const long = 'Una frase inventada y muy larga para probar que una lista con sublistas se ve bien y que el texto largo no se salga nunca de la pantalla aunque la ventana sea angosta';
  await page.getByLabel('Paste or write what you have in mind').fill(`- Primera tarea\n  - Leer el resumen\n  - Hacer la prueba\n- Segunda tarea\n- ${long}`);
  await page.getByRole('status').getByText('This adds 3 tasks to the backlog, with 2 checklist items.').waitFor();
  await page.getByRole('list', { name: 'Tasks to add' }).getByText('Leer el resumen').waitFor();
  await shot('inbox-preview');
  await page.getByRole('button', { name: 'Add 3 tasks' }).click();
  const group = page.getByRole('region', { name: 'Harbor Studio backlog' });
  await group.getByText('3 tasks to review').waitFor();
  await group.locator('td.idea-col-checklist').getByText('0 of 2 done').waitFor();
  const titles = () => group.locator('.idea-toggle span').allInnerTexts();
  assert.deepEqual((await titles()).slice(0, 2), ['Primera tarea', 'Segunda tarea'], 'A pasted list keeps its order.');

  // Order and priority.
  await group.getByRole('button', { name: 'Move Segunda tarea up' }).click();
  await until(async () => (await titles())[0] === 'Segunda tarea', 'moving a task up');
  await group.locator('.idea-row').nth(0).locator('.idea-grip').dragTo(group.locator('.idea-row').nth(1));
  await until(async () => (await titles())[0] === 'Primera tarea', 'dragging a task');
  await group.getByLabel(/^Priority of Una frase/).selectOption('high');
  await group.getByRole('button', { name: 'Sort by priority' }).click();
  await until(async () => (await titles())[0].startsWith("Una frase"), 'sorting by priority');
  await shot('inbox-list');

  // A row opens its details beside the table, and Escape saves and closes them.
  const details = page.getByRole('complementary', { name: 'Backlog item details' });
  await group.getByRole('button', { name: 'Segunda tarea', exact: true }).click();
  await details.getByRole('button', { name: 'Details', exact: true }).click();
  await details.getByRole('textbox', { name: 'Details' }).fill('Lo que se sabe **hasta ahora**');
  const sourceToggle = details.getByRole('button', { name: 'Markdown' });
  assert.equal(await sourceToggle.getAttribute('aria-pressed'), 'false', 'Editing starts in the rich editor.');
  await sourceToggle.click();
  assert.equal(await sourceToggle.getAttribute('aria-pressed'), 'true', 'The Markdown source can be shown.');
  await details.getByRole('textbox', { name: 'Details' }).focus();
  const tableBox = await group.locator('table').boundingBox();
  const detailsBox = await details.boundingBox();
  assert.ok(tableBox.x + tableBox.width <= detailsBox.x + 1, 'A wide window shows the details beside the table.');
  await shot('inbox-details');
  await page.keyboard.press('Escape');
  await details.waitFor({ state: 'detached' });
  await group.getByText('Lo que se sabe **hasta ahora**').first().waitFor();

  // The person can change the prompt first. Then the assistant suggests a better description, read-only, and Accept replaces only the description.
  await group.getByRole('button', { name: 'Segunda tarea', exact: true }).click();
  await details.getByRole('button', { name: 'Improve description' }).click();
  const promptStep = page.getByRole('dialog', { name: 'Improve description' });
  await promptStep.getByText('Keep every fact and decision').waitFor();
  assert.equal(existsSync(join(root, 'suggestion.json')), false, 'The assistant does not run before the prompt is sent.');
  await promptStep.getByRole('textbox', { name: 'Prompt' }).focus();
  await page.keyboard.type('Nombra los archivos que cambian. ');
  await shot('inbox-suggestion-prompt');
  await promptStep.getByRole('button', { name: 'Send' }).click();
  const suggestion = page.getByRole('dialog', { name: 'Suggested description' });
  await suggestion.getByText('Mejor descripción').waitFor();
  await shot('inbox-suggestion');
  await suggestion.getByRole('button', { name: 'Accept' }).click();
  await suggestion.waitFor({ state: 'detached' });
  await until(async () => (await invoke('getSnapshot')).tasks.find((item) => item.title === 'Segunda tarea')?.description === 'Mejor descripción **sugerida**', 'saving the accepted description');
  const improved = (await invoke('getSnapshot')).tasks.find((item) => item.title === 'Segunda tarea');
  assert.equal(improved.status, 'idea', 'An improved item stays in the backlog.');
  const suggestionRun = JSON.parse(readFileSync(join(root, 'suggestion.json'), 'utf8'));
  assert.equal(suggestionRun.args[suggestionRun.args.indexOf('--allowedTools') + 1], 'Read,Grep,Glob', 'The assistant can only read.');
  assert.ok(suggestionRun.args[1].includes('Lo que se sabe **hasta ahora**'), 'The assistant gets the current description.');
  assert.ok(suggestionRun.args[1].includes('Nombra los archivos que cambian.'), 'The assistant gets what the person added to the prompt.');
  assert.ok(suggestionRun.args[1].includes('Keep every fact and decision'), 'The rest of the default prompt stays.');
  await page.keyboard.press('Escape');
  await details.waitFor({ state: 'detached' });

  // The chat answers from the tasks of the client and nothing else, and its related task opens from the answer.
  const chat = page.getByRole('region', { name: 'Backlog chat' });
  await chat.getByRole('button', { name: 'Already done or planned?' }).click();
  await chat.getByLabel('Client to ask about').selectOption(platform.id);
  await chat.getByRole('textbox').fill('¿Ya pensamos en la primera tarea?');
  await chat.getByRole('button', { name: 'Ask' }).click();
  await chat.getByText('ya está planeado').waitFor();
  const relatedTasks = chat.getByRole('list', { name: 'Related tasks' }).getByRole('button');
  assert.equal(await relatedTasks.count(), 1, 'A task the agent made up is not shown.');
  assert.match(await relatedTasks.innerText(), /Primera tarea\s+backlog/, 'A related task shows its real status.');
  const chatRun = JSON.parse(readFileSync(join(root, 'chat.json'), 'utf8'));
  assert.equal(chatRun.args[chatRun.args.indexOf('--tools') + 1], '', 'The chat has no tool.');
  assert.equal(chatRun.args.includes('--add-dir'), false, 'The chat gets no folder.');
  assert.deepEqual(readdirSync(chatRun.cwd), [], 'The chat runs in an empty folder.');
  assert.ok(chatRun.input.includes('Primera tarea\nStatus: backlog'), 'The chat gets the tasks with their status.');
  assert.ok(chatRun.input.includes('Mejor descripción **sugerida**'), 'The chat gets the descriptions.');
  assert.ok(chatRun.input.includes('¿Ya pensamos en la primera tarea?'), 'The chat gets the question.');
  assert.equal(chatRun.input.includes(repo), false, 'The chat is told about no repository.');
  await shot('inbox-chat');
  await relatedTasks.click();
  await details.getByRole('textbox', { name: 'Title' }).waitFor();
  await page.keyboard.press('Escape');
  await details.waitFor({ state: 'detached' });

  // Long text stays inside the page, at a large, a normal and a narrow size.
  await page.setViewportSize({ width: 2560, height: 1300 });
  await page.waitForTimeout(150);
  await noSidewaysOverflow('.inbox-page', 'The large backlog');
  const large = await page.evaluate(() => ({ table: document.querySelector('.inbox-table').getBoundingClientRect().width, page: document.querySelector('.inbox-page').getBoundingClientRect().width }));
  assert.ok(large.table > large.page * 0.9, 'The table uses the width of a large window.');
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.waitForTimeout(150);
  await noSidewaysOverflow('.inbox-page', 'The backlog');
  await page.setViewportSize({ width: 640, height: 760 });
  await page.waitForTimeout(150);
  await noSidewaysOverflow('.inbox-page', 'The narrow backlog');
  await shot('inbox-narrow');
  await group.getByRole('button', { name: 'Segunda tarea', exact: true }).click();
  const narrowDetails = await details.boundingBox();
  const narrowPage = await page.locator('.inbox-page').boundingBox();
  assert.equal(Math.round(narrowDetails.width), Math.round(narrowPage.width), 'A narrow window shows the details over the table.');
  await shot('inbox-narrow-details');
  await details.getByRole('button', { name: 'Close details' }).click();
  await details.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 1280, height: 860 });

  // The tree says what a client holds.
  await page.getByRole('button', { name: 'Backlog of Harbor Studio' }).click();
  await page.getByRole('tab', { name: /^Backlog/, selected: true }).waitFor();
  await page.getByRole('button', { name: 'Tasks of Harbor Studio' }).click();
  await page.getByRole('tab', { name: 'Tasks', selected: true }).waitFor();

  // An area with no code: its own documents and links, and its checklist reaches the agent.
  await page.getByRole('button', { name: 'Areas of Harbor Studio' }).click();
  await page.getByRole('tab', { name: 'Areas', selected: true }).waitFor();
  await page.getByRole('button', { name: 'Slack' }).click();
  await page.getByLabel('Link address').fill('acme.slack.com');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByText('https://acme.slack.com').waitFor();
  await page.getByLabel('Link name').fill('Bad');
  await page.getByLabel('Link address').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByText('Write a web address, starting with https://.').waitFor();
  await page.getByLabel('Link name').fill('');
  await page.getByLabel('Link address').fill('');
  await page.getByLabel('New area name').fill('Reportes de campo');
  await page.getByRole('button', { name: 'Add area' }).click();
  await page.getByRole('heading', { name: 'Reportes de campo' }).waitFor();
  await page.getByRole('button', { name: 'Instructions.md' }).click();
  await page.getByRole('button', { name: 'Edit in VS Code' }).click();
  await shot('project');
  const project = (await invoke('getSnapshot')).companies.find((item) => item.id === platform.id).subdomains.find((item) => item.name === 'Reportes de campo');
  assert.equal(project.folder, 'reportes-de-campo', 'An area folder is named after the area.');
  const projectFolder = join(home, 'companies', platform.id, 'areas', project.folder);
  await page.waitForTimeout(500);
  assert.ok(readFileSync(editorLog, 'utf8').includes(join(projectFolder, 'Instructions.md')), 'a project file opens in the editor');
  writeFileSync(join(projectFolder, 'Instructions.md'), '# Instrucciones\n\nLeer la guia antes de empezar.\n');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.getByText('Leer la guia antes de empezar.').waitFor();

  await page.getByLabel('New document name').fill('Reporte 12');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.getByRole('button', { name: 'Reporte 12.md' }).waitFor();
  await page.waitForTimeout(500);
  assert.ok(readFileSync(editorLog, 'utf8').includes(join(projectFolder, 'Reporte 12.md')), 'a new document opens in the editor');
  await page.getByRole('button', { name: 'Open area in VS Code' }).click();
  await page.getByText(/^Opened in VS Code/).waitFor();
  await until(() => readFileSync(editorLog, 'utf8').split('\n').includes(projectFolder), 'the area to open in the editor');
  await page.getByRole('tab', { name: /^Links/ }).click();
  await page.getByLabel('Link name').fill('Guia');
  await page.getByLabel('Link address').fill('guia.acme.dev');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByText('https://guia.acme.dev').waitFor();

  // Renaming the area renames its folder, and its documents stay with it.
  const areaFolderNow = async () => (await invoke('getSnapshot')).companies.find((item) => item.id === platform.id).subdomains.find((item) => item.id === project.id).folder;
  const renameArea = async (name, folder) => {
    await page.getByRole('tab', { name: 'Settings' }).last().click();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await page.getByRole('textbox', { name: 'Name', exact: true }).blur();
    await until(async () => (await areaFolderNow()) === folder, `the folder of the area to be ${folder}`);
    await page.getByText(`areas/${folder}`).waitFor();
  };
  await renameArea('Reportes del campo', 'reportes-del-campo');
  const renamedFolder = join(home, 'companies', platform.id, 'areas', 'reportes-del-campo');
  assert.ok(!existsSync(projectFolder), 'The folder with the old name is gone.');
  assert.ok(readFileSync(join(renamedFolder, 'Instructions.md'), 'utf8').includes('Leer la guia antes de empezar.'), 'The files of a renamed area keep their content.');
  await page.getByRole('tab', { name: 'Documents' }).last().click();
  await page.getByRole('button', { name: 'Reporte 12.md' }).waitFor();
  await renameArea('Reportes de campo', 'reportes-de-campo');
  assert.ok(existsSync(join(projectFolder, 'Reporte 12.md')), 'Renaming it back brings the folder back.');

  await page.getByRole('tab', { name: /^Tasks/ }).last().click();

  await page.getByRole('button', { name: 'New task' }).last().click();
  await page.getByLabel('Task title').or(page.getByLabel('Title')).first().fill('Revisar reporte 12');
  assert.equal(await page.getByRole("combobox", { name: /^Area/ }).inputValue(), project.id);
  await page.getByRole('button', { name: 'Create and start session' }).click();
  await page.getByTestId('terminal').waitFor();
  await until(() => existsSync(launchLog), 'the agent to start');
  const first = JSON.parse(readFileSync(launchLog, 'utf8').trim().split('\n')[0]);
  assert.equal(first.cwd, projectFolder, 'A client with no repositories works in the private folder of the area.');
  assert.ok(first.prompt.includes('Reportes de campo'), 'The agent knows the area.');
  assert.ok(first.prompt.includes('- Slack: https://acme.slack.com'), 'The agent knows the links.');
  assert.ok(first.prompt.includes('- Guia: https://guia.acme.dev'), 'The agent knows the links of the area.');
  await page.getByRole('tab', { name: 'Overview' }).click();
  await page.getByRole('region', { name: 'Where this task is' }).locator('[aria-current="step"]').getByText('In progress').waitFor();
  assert.equal(await page.getByText('Ready to merge').count(), 0, 'A task with no code has no merge step.');
  assert.equal(await page.getByRole('region', { name: 'Code' }).count(), 0);
  const checklist = page.getByRole('region', { name: 'Checklist' });
  await checklist.getByPlaceholder('Add a checklist item').fill('Enviar el reporte');
  await checklist.getByRole('button', { name: 'Add', exact: true }).click();
  await checklist.getByRole("checkbox", { name: "Enviar el reporte" }).click();
  await checklist.getByText('1 of 1 done').waitFor();
  await shot('task-without-code');
  await page.getByRole('button', { name: 'Stop session' }).click();
  await page.getByRole('button', { name: 'Resume session' }).waitFor();

  // Commit identity: nothing is written until the person accepts it.
  const before = readFileSync(gitConfig, 'utf8');
  await page.getByRole('button', { name: 'Settings for Acme' }).click();
  await page.getByRole('button', { name: 'Commit identity' }).click();
  await page.getByRole('heading', { name: 'Who commits for this client?' }).waitFor();
  await page.getByLabel('Name for commits').fill('Acme Dev');
  await page.getByLabel('Email for commits').fill('dev@acme.dev');
  await page.getByLabel('GitHub user').fill('dev-acme');
  assert.equal(await page.getByLabel('Folder of this client').inputValue(), '~/clients/acme/api/', 'It suggests a folder from the repositories.');
  await page.getByLabel('Folder of this client').fill('~/clients/acme');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  const preview = page.getByLabel('Changes to your git config');
  await preview.getByText('[includeIf "gitdir:~/clients/acme/"]').waitFor();
  await shot('identity-preview');
  assert.equal(readFileSync(gitConfig, 'utf8'), before, 'A preview writes nothing.');
  await page.getByRole('button', { name: 'Apply to my git config' }).click();
  await page.getByRole('list', { name: 'Repositories and their identity' }).getByText('commits as dev@acme.dev').waitFor();
  await shot('identity-applied');
  assert.equal(git(repo, 'config', 'user.email'), 'dev@acme.dev');
  assert.equal(git(root, 'config', 'user.email'), 'me@personal.dev', 'Other folders keep their identity.');
  assert.equal(git(root, 'config', '--global', 'alias.st'), 'status', 'Other settings stay.');
  assert.ok(readFileSync(gitConfig, 'utf8').startsWith(before), 'The config only grows.');

  // Sessions of this client commit with its identity, in the task's own copy too.
  const task = await invoke('createTask', { companyId: acme.id, title: 'Con identidad', projectIds: ['api'] });
  await invoke('startSession', task.id);
  await until(() => readFileSync(launchLog, 'utf8').trim().split('\n').length === 2, 'the second agent');
  const second = JSON.parse(readFileSync(launchLog, 'utf8').trim().split('\n')[1]);
  assert.equal(second.author, 'dev@acme.dev');
  assert.ok(second.prompt.includes('Acme Dev <dev@acme.dev>'));
  assert.equal(git(second.cwd, 'config', 'user.email'), 'dev@acme.dev', 'The task copy uses the rule of the folder.');

  // A task created in the wrong client moves to the right one before it starts.
  const misplaced = await invoke('createTask', { companyId: platform.id, title: 'Tarea en otro cliente' });
  await invoke('reorderTasks', []);
  await page.getByRole('region', { name: 'Harbor Studio tasks' }).locator('.tree-task[title="Tarea en otro cliente"]').click();
  await page.getByRole('tab', { name: 'Task settings' }).click();
  await page.getByRole('combobox', { name: /^Client/ }).selectOption(acme.id);
  await page.getByRole('alert').getByText('Move to Acme? It gets a new number there').waitFor();
  await shot('move-task-confirm');
  await page.getByRole('button', { name: 'Move task' }).click();
  await until(async () => (await invoke('getSnapshot')).tasks.find((item) => item.id === misplaced.id)?.companyId === acme.id, 'the task to move to Acme');
  await page.getByRole('region', { name: 'Acme tasks' }).locator('.tree-task[title="Tarea en otro cliente"]').waitFor();
  assert.equal(await page.getByRole('combobox', { name: /^Client/ }).inputValue(), acme.id, 'The task stays open, now in its new client.');
  assert.equal(existsSync(join(home, 'companies', platform.id, 'tasks', `${misplaced.id}.json`)), false, 'Nothing of the task stays in the client it left.');
  await shot('move-task-done');

  // A task that already has a session is copied instead, and stays where it is.
  await page.getByRole('region', { name: 'Acme tasks' }).locator('.tree-task[title="Con identidad"]').click();
  await page.getByRole('tab', { name: 'Task settings' }).click();
  await page.getByRole('combobox', { name: /^Client/ }).selectOption(platform.id);
  await page.getByRole('alert').getByText('already started, so it cannot be moved').waitFor();
  await page.getByRole('button', { name: 'Cancel' }).click();
  assert.equal((await invoke('getSnapshot')).tasks.find((item) => item.id === task.id).companyId, acme.id);

  // A task is split into subtasks from the "+" of its row. It leaves Tasks for Epics, and each subtask shows under it.
  const epic = await invoke('createTask', { companyId: acme.id, title: 'Epica de prueba' });
  await invoke('reorderTasks', []);
  const acmeTasks = page.getByRole('region', { name: 'Acme tasks' });
  const openTasks = acmeTasks.getByRole('group', { name: 'Acme open tasks' });
  const acmeEpics = acmeTasks.getByRole('group', { name: 'Acme epics' });
  const addSubtask = async (title, list, label) => {
    const add = list.getByRole('button', { name: `New subtask of ${acme.id}#${epic.number}, in ${label}`, exact: true });
    // The list can still move the row away from the pointer, which hides the button, so it is pointed at again.
    for (let attempt = 1; ; attempt += 1) {
      await list.locator('.tree-task[title="Epica de prueba"]').hover();
      try {
        await add.click({ timeout: 2_000 });
        break;
      } catch (error) {
        if (attempt === 5) throw error;
      }
    }
    await page.getByRole('note', { name: 'Epic of this task' }).getByText('Epica de prueba').waitFor();
    assert.equal(await page.getByRole('combobox', { name: /^Client/ }).count(), 0, 'A subtask stays in the client of its epic.');
    await page.getByLabel('Task title').fill(title);
    await page.getByRole('button', { name: 'Create task', exact: true }).click();
    await acmeEpics.getByRole('group', { name: 'Subtasks of Epica de prueba' }).locator(`.tree-task[title="${title}"]`).waitFor();
  };
  await addSubtask('Subtarea uno', openTasks, 'Acme open tasks');
  assert.equal(await openTasks.locator('.tree-task[title="Epica de prueba"]').count(), 0, 'An epic is not listed among the tasks.');
  await addSubtask('Subtarea dos', acmeEpics, 'Acme epics');
  await openTasks.locator('.tree-task[title="Subtarea dos"]').getByTitle(`Subtask of ${acme.id}#${epic.number} Epica de prueba`).waitFor();
  const left = async (row) => (await row.locator('.tree-task-title').boundingBox()).x;
  assert.ok((await left(acmeEpics.locator('.tree-task[title="Subtarea uno"]'))) > (await left(acmeEpics.locator('.tree-task[title="Epica de prueba"]'))) + 20, 'A subtask starts clearly to the right of its epic.');
  const subtasks = (await invoke('getSnapshot')).tasks.filter((item) => item.parentId === epic.id);
  assert.deepEqual(subtasks.map((item) => item.title).sort(), ['Subtarea dos', 'Subtarea uno']);
  await acmeEpics.getByText('0/2', { exact: true }).waitFor();
  await invoke('updateTask', subtasks[0].id, { status: 'done' });
  await invoke('reorderTasks', []);
  await acmeEpics.getByText('1/2', { exact: true }).waitFor();
  await shot('subtasks-under-epic');
  await acmeEpics.getByRole('button', { name: `Fold the subtasks of ${acme.id}#${epic.number}`, exact: true }).click();
  assert.equal(await acmeEpics.getByRole('group', { name: 'Subtasks of Epica de prueba' }).count(), 0, 'A folded epic hides its subtasks.');
  await acmeEpics.getByRole('button', { name: `Show the subtasks of ${acme.id}#${epic.number}`, exact: true }).click();

  // Removing the epic in the settings takes the task out of Epics, and it stays in Tasks.
  await acmeEpics.locator(`.tree-task[title="${subtasks[1].title}"]`).click();
  await page.getByRole('tab', { name: 'Task settings' }).click();
  await page.getByRole('combobox', { name: /^Epic/ }).selectOption('');
  await until(async () => (await invoke('getSnapshot')).tasks.find((item) => item.id === subtasks[1].id)?.parentId === undefined, 'the task to leave its epic');
  await acmeEpics.getByText('1/1', { exact: true }).waitFor();
  await shot('subtask-removed-from-epic');

  // Nothing of this client reached the repository.
  assert.equal(git(repo, 'status', '--porcelain'), '');
  assert.deepEqual(failures, []);
  console.log('clients test passed');
} finally {
  await app.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
