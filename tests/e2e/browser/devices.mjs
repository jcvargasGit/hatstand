// A second computer, through an address with HTTPS: it pairs, hides what it cannot do, shares a note and a terminal, and loses its access.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:tls';
import { SANDBOX, eventually, withHatstand } from './hatstand.mjs';

const HOST = 'hatstand.example.test';

/** What Tailscale or a proxy does: receives HTTPS and passes everything to the server. */
async function startProxy() {
  const folder = mkdtempSync(join(tmpdir(), 'hatstand-proxy-'));
  const [key, cert] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=${HOST}`, '-keyout', key, '-out', cert], { stdio: 'ignore' });
  let target = 0;
  const proxy = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (incoming) => {
    const outgoing = connect(target, '127.0.0.1');
    incoming.pipe(outgoing).pipe(incoming);
    for (const [one, other] of [[incoming, outgoing], [outgoing, incoming]]) one.on('error', () => other.destroy());
  });
  rmSync(folder, { recursive: true, force: true });
  await new Promise((done) => proxy.listen(0, '127.0.0.1', done));
  return { port: proxy.address().port, passTo: (port) => (target = port), stop: () => proxy.close() };
}

const proxy = await startProxy();
const outside = `https://${HOST}:${proxy.port}`;

await withHatstand(
  'devices',
  async ({ openPage, call, port }) => {
    proxy.passTo(port);
    const desk = await openPage({ device: 'Desk' });
    const laptop = await openPage({ base: outside, device: 'Laptop', context: { ignoreHTTPSErrors: true, viewport: { width: 900, height: 600 } } });
    const { tasks, companies } = await call('getSnapshot');
    const address = `/c/acme/tasks/${tasks[0].id}`;
    await call('setAutoSendPrompt', { enabled: false });
    await call('updateTask', { taskId: tasks[0].id, patch: { isolated: false, projectIds: [companies[0].projects[0].id] } });

    // What opens on the computer of the server is only offered there.
    await Promise.all([desk.goto(new URL(address, desk.url()).href), laptop.goto(outside + address)]);
    await desk.getByRole('button', { name: 'Edit in VS Code' }).waitFor();
    await laptop.getByRole('heading', { name: tasks[0].title }).waitFor();
    assert.equal(await laptop.getByRole('button', { name: /Open in|Edit in/ }).count(), 0, 'the other computer does not offer the editor');

    // One terminal on both, with the size of the one that typed last.
    await desk.getByRole('tab', { name: 'Terminal' }).click();
    await desk.getByRole('button', { name: 'Start a session' }).click();
    const session = await eventually(async () => (await call('getSnapshot')).sessions[0], (found) => found?.draft === true, 'the prompt waits');
    await laptop.getByTestId('terminal').waitFor();
    const output = async () => (await call('readSessionOutput', { sessionId: session.id })).text;
    const sizeAfterTyping = async (page, from) => {
      await page.getByTestId('terminal').click();
      await page.keyboard.press('Control+u');
      await page.keyboard.type('/size');
      await page.keyboard.press('Enter');
      const text = await eventually(output, (now) => /size \d+x\d+\s*$/.test(now) && now.length > from, 'the agent says its size');
      return { size: text.match(/size (\d+x\d+)/g).at(-1), end: text.length };
    };
    const first = await sizeAfterTyping(desk, 0);
    const second = await sizeAfterTyping(laptop, first.end);
    assert.notEqual(first.size, second.size, 'the terminal takes the size of the page that types');

    // A note changed on both asks which one to keep.
    const noteOf = (page) => page.getByLabel('Task note').first();
    for (const page of [desk, laptop]) {
      if ((await noteOf(page).count()) === 0) await page.getByRole('button', { name: 'Show agent work' }).click();
      await noteOf(page).waitFor();
    }
    const room = await laptop.locator('.terminal-note-editor .markdown-editor').evaluate((element) => element.clientHeight);
    assert.ok(room >= 40, `a small window keeps room to write the note: ${room}px`);
    const readNote = () => call('readTaskNote', { taskId: tasks[0].id });
    await noteOf(desk).fill('Written at the desk');
    await eventually(readNote, (note) => note.includes('Written at the desk'), 'the first note is saved');
    await noteOf(laptop).fill('Written on the laptop');
    await laptop.getByText('This note also changed in another place.').waitFor();
    assert.match(await readNote(), /at the desk/, 'nothing is lost before choosing');
    await laptop.getByRole('button', { name: 'Keep both, one after the other' }).click();
    await eventually(readNote, (note) => note.includes('at the desk') && note.includes('on the laptop'), 'both notes are kept');

    // The desk removes the laptop.
    await desk.goto(new URL('/settings', desk.url()).href);
    const devices = desk.getByRole('region', { name: 'Devices' });
    await devices.getByText('This device').waitFor();
    await devices.getByRole('button', { name: 'Add a device' }).click();
    await devices.getByText(`${outside}/pair#`).waitFor();
    await devices.getByRole('button', { name: 'Remove Laptop' }).click();
    await devices.getByRole('button', { name: 'Remove device' }).click();
    await laptop.getByRole('heading', { name: 'Pair this device' }).waitFor();
    await devices.getByText('Laptop').waitFor({ state: 'detached' });
  },
  { ...SANDBOX, env: () => ({ HATSTAND_ORIGINS: outside }), browserArgs: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`] },
);
proxy.stop();
