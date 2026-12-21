// The client and the guide of the tasks on screen stay at the top of the sidebar while it scrolls.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp } from './app.mjs';

const shots = process.env.HATSTAND_SHOTS;
const root = realpathSync(mkdtempSync(join(tmpdir(), 'hatstand-sidebar-')));
const TASKS = 16;

const app = await startApp({ home: join(root, 'home'), path: '/usr/bin:/bin', viewport: { width: 1280, height: 640 } });
const { page, invoke } = app;
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
};

try {
  for (const [name, color] of [['Acme Studio', '#5BB8A6'], ['Beta Retail', '#E0A04E']]) {
    const client = await invoke('createCompany', name, color);
    for (let index = 1; index <= TASKS; index += 1) {
      await invoke('createTask', { companyId: client.id, title: `${name} task ${index}`, ...(index % 2 ? { playbookId: 'implement' } : {}) });
    }
  }
  await page.reload();
  const list = page.locator('.sidebar-scroll');
  const acme = page.getByRole('region', { name: 'Acme Studio tasks' });
  const beta = page.getByRole('region', { name: 'Beta Retail tasks' });
  await beta.getByRole('button', { name: /Beta Retail task 1\b/ }).waitFor();

  /** What the person sees at the top of the list: the client, and the heading below it. */
  const onTop = () =>
    list.evaluate((element) => {
      const { left, top } = element.getBoundingClientRect();
      const textAt = (offset) => document.elementFromPoint(left + 60, top + offset)?.closest('.tree-client-row, .tree-sticky-heading')?.textContent ?? '';
      return { client: textAt(16), heading: textAt(48) };
    });
  const scrollTo = async (task) => {
    await task.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(100);
  };

  const guideOf = (region, index) => region.locator('.task-tree-guide-line').nth(index).textContent();
  const second = acme.locator('.task-tree-guide').nth(1);
  await scrollTo(second.locator('.tree-task').nth(3));
  const inAcme = await onTop();
  assert.match(inAcme.client, /Acme Studio/, 'the client of the tasks stays at the top');
  assert.equal(inAcme.heading, await guideOf(acme, 1), 'and the guide of the tasks stays under it');
  await shot('sidebar-first-client');

  await scrollTo(beta.locator('.task-tree-guide').first().locator('.tree-task').nth(3));
  const inBeta = await onTop();
  assert.match(inBeta.client, /Beta Retail/, 'the next client takes its place');
  assert.equal(inBeta.heading, await guideOf(beta, 0));
  await shot('sidebar-second-client');

  await beta.getByRole('button', { name: 'Collapse Beta Retail' }).click();
  await page.waitForTimeout(100);
  const row = await beta.locator('.tree-client-row').boundingBox();
  const view = await list.boundingBox();
  assert.ok(row.y >= view.y - 1 && row.y + row.height <= view.y + view.height + 1, 'a client that was folded stays on screen');
  console.log('sidebar test passed');
} catch (error) {
  await shot('sidebar-failure');
  throw error;
} finally {
  await app.close();
  rmSync(root, { recursive: true, force: true });
}
