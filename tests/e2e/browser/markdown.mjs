// Tables, code and real Mermaid diagrams, in a preview and in the editor, under the security policy of the page.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp } from './app.mjs';

const shots = process.env.HATSTAND_SHOTS;
const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-markdown-')));
const home = join(root, 'home');

const columns = Array.from({ length: 14 }, (_, index) => `Column number ${index + 1}`);
const row = (cells) => `| ${cells.join(' | ')} |`;
const WIDE_TABLE = [row(columns), row(columns.map(() => '---')), row(columns.map((_, index) => `value-${index + 1}`))].join('\n');
const DIAGRAM = '```mermaid\nflowchart LR\n  Draft --> Review{Ready?}\n  Review -->|yes| Done\n```';
const HOSTILE = '```mermaid\nflowchart LR\n  A["<img src=x onerror=window.hacked=1>"] --> B\n  click A "javascript:window.hacked=1"\n```';
const BROKEN = '```mermaid\nflowchart LR\n  A --\n```';
const NOTES = ['# Report', WIDE_TABLE, '- [x] Done\n- [ ] Open', '```ts\nconst total: number = 3 // all\n```', DIAGRAM, HOSTILE, BROKEN].join('\n\n');
const DESCRIPTION = `Intro\n\n${WIDE_TABLE}\n\nMiddle\n\n${DIAGRAM}\n\nEnd`;

const app = await startApp({ home, path: '/usr/bin:/bin', viewport: { width: 1280, height: 900 } });
const { page, invoke } = app;
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
};
const failures = [];
// Mermaid cleans the text of a diagram in a document where nothing runs. Chrome 158 reports the handlers it finds there too. Other versions do not.
const reportsInertHandlers = page.context().browser().version().startsWith('158.');
const isInertHandler = (text) => reportsInertHandlers && text.startsWith('Executing inline event handler violates');
page.on('pageerror', (error) => failures.push(`page error: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error' && !isInertHandler(message.text())) failures.push(`console: ${message.text()}`);
});

const isDrawn = (image) => image.evaluate((element) => element.complete && element.naturalWidth > 0);
const pageScrollsSideways = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

try {
  const client = await invoke('createCompany', 'Acme Studio', '#5BB8A6');
  const task = await invoke('createTask', { companyId: client.id, title: 'Read the report', description: DESCRIPTION });
  writeFileSync(join(home, 'companies', client.id, 'tasks', `${task.id}.report.md`), NOTES);
  await page.reload();
  await page.getByRole('button', { name: /^Acme Studio/ }).first().click();
  await page.getByRole('button', { name: /Read the report/ }).first().click();

  // The preview.
  await page.getByRole('button', { name: 'Read report.md' }).click();
  const report = page.locator('.task-output-body');
  const table = report.getByRole('region', { name: 'Table' });
  await table.getByRole('cell', { name: 'value-14' }).waitFor();
  assert.ok(await table.evaluate((element) => element.scrollWidth > element.clientWidth), 'a wide table scrolls inside itself');
  assert.equal(await pageScrollsSideways(), false, 'and does not push the page');
  await report.locator('.code-keyword', { hasText: 'const' }).waitFor();
  const diagrams = report.getByRole('img', { name: 'Diagram' });
  await diagrams.nth(1).waitFor();
  assert.ok(await isDrawn(diagrams.nth(0)), 'the diagram is drawn');
  assert.ok(await isDrawn(diagrams.nth(1)), 'a hostile diagram is only a drawing');
  assert.doesNotMatch(decodeURIComponent(await diagrams.nth(1).getAttribute('src')), /<[^>]*\sonerror|javascript:/i, 'and keeps no code');
  await report.getByText('This diagram could not be drawn.').waitFor();
  assert.equal(await page.evaluate(() => window.hacked), undefined, 'nothing in a diagram runs');
  const lightSource = await diagrams.nth(0).getAttribute('src');
  const otherTheme = (await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)) ? 'light' : 'dark';
  await diagrams.nth(0).scrollIntoViewIfNeeded();
  await shot('markdown-preview');
  await page.emulateMedia({ colorScheme: otherTheme });
  await page.waitForFunction((before) => document.querySelector('.task-output-body .mermaid-diagram img').src !== before, lightSource);
  await shot('markdown-preview-other-theme');
  await table.scrollIntoViewIfNeeded();
  await shot('markdown-preview-table');

  // The editor.
  await page.getByRole('tab', { name: 'Task settings' }).click();
  const field = page.locator('.markdown-field').first();
  await field.getByText('Intro').click();
  const editor = field.locator('.cm-content');
  await editor.waitFor();
  const drawn = field.locator('.cm-md-drawn');
  await drawn.getByRole('img', { name: 'Diagram' }).waitFor();
  assert.equal(await drawn.count(), 2, 'the table and the diagram are drawn');
  const drawnTable = drawn.getByRole('region', { name: 'Table' });
  assert.ok(await drawnTable.evaluate((element) => element.scrollWidth > element.clientWidth), 'a wide table keeps its words whole in the editor too');
  const toolbar = field.getByRole('toolbar', { name: 'Formatting' });
  await shot('markdown-editor');
  assert.equal(await pageScrollsSideways(), false, 'a drawn table does not push the page');

  // The arrow keys enter each block and come out of it.
  const activeText = () => page.evaluate(() => getSelection().focusNode?.parentElement?.closest('.cm-line')?.textContent ?? '');
  await editor.getByText('Intro', { exact: true }).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelectorAll('.cm-md-drawn').length === 1);
  assert.ok((await activeText()).startsWith('| Column number 1 |'), 'the arrow down enters the table');
  await shot('markdown-editor-inside');
  await editor.getByText('End', { exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.cm-md-drawn').length === 2);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => document.querySelectorAll('.cm-md-drawn').length === 1);
  assert.equal(await activeText(), '```', 'the arrow up enters the diagram from its end');

  // A click enters, and leaving the field saves the same text.
  await editor.getByText('Middle', { exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.cm-md-drawn').length === 2);
  await drawn.getByRole('img', { name: 'Diagram' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.cm-md-drawn').length === 1);
  assert.ok(await toolbar.isVisible(), 'a click on a drawn block keeps the field open');
  await page.keyboard.press('Escape');
  await toolbar.waitFor({ state: 'detached' });
  const saved = (await invoke('getSnapshot')).tasks.find((item) => item.id === task.id);
  assert.equal(saved.description, DESCRIPTION, 'looking at the text does not change it');

  assert.deepEqual(failures, [], 'the page reported no errors');
  console.log('markdown test passed');
} catch (error) {
  await shot('markdown-failure');
  console.error('page errors:', failures);
  throw error;
} finally {
  await app.close();
  rmSync(root, { recursive: true, force: true });
}
