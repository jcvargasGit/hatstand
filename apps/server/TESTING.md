# Test the server by hand

Commands to copy, in order. They use `~/.hatstand-server-dev`, a folder that only the server uses. `apps/server/test/testing-guide.test.ts` runs every command of this file against a throwaway server, so none of them is out of date.

## Start it

In one terminal:

```bash skip
pnpm server:start
```

It prints its address and a link that pairs your browser. Press Ctrl+C to stop it.

In another terminal, get a token to call it by hand:

```bash
TOKEN=$(pnpm -s server:token)
```

A list of every method, with a form to try each one, is at `http://127.0.0.1:4317/docs`.

## Phase 2: the template

A method that only reads:

```bash
curl -s http://127.0.0.1:4317/api/v1/listDevices -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'
```

```json expect
{ "ok": true }
```

A wrong argument. Nothing runs:

```bash
curl -s http://127.0.0.1:4317/api/v1/removeDevice -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"deviceId":"../x"}'
```

```json expect
{ "ok": false, "error": { "code": "INVALID_PARAMS" } }
```

Without a token:

```bash
curl -s http://127.0.0.1:4317/api/v1/listDevices -H "Content-Type: application/json" -d '{}'
```

```json expect
{ "ok": false, "error": { "code": "UNAUTHORIZED" } }
```

From another web site, with a token:

```bash
curl -s http://127.0.0.1:4317/api/v1/listDevices -H "Origin: https://evil.example.com" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'
```

```json expect
{ "ok": false, "error": { "code": "REFUSED" } }
```

Devices. The first command gives a link for a new one, and the second lists them:

```bash
pnpm -s server:pair
pnpm -s server:devices
```

## Phase 3: data

Create a client and a task, and read them. Stop the server, start it again, and they are still there:

```bash
call() { curl -s "http://127.0.0.1:4317/api/v1/$1" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d "$2"; }
call createCompany '{"name":"Acme","color":"#3b82f6"}'
```

```json expect
{ "ok": true, "result": { "id": "acme" } }
```

```bash
call createTask '{"input":{"companyId":"acme","title":"Pay the invoices"}}'
```

```json expect
{ "ok": true, "result": { "title": "Pay the invoices", "companyId": "acme" } }
```

```bash
call getSnapshot '{}'
```

```json expect
{ "ok": true, "result": { "companies": [{ "id": "acme" }] } }
```

## Phase 4A: your repositories

Choose a folder as the page does. It gives names, never what is inside a file:

```bash
call listFolder '{"kind":"directory"}'
```

```json expect
{ "ok": true, "result": { "entries": [] } }
```

Look for the repositories in a folder:

```bash
call scanRepos '{"dir":"/a/folder/that/is/not/there"}'
```

```json expect
{ "ok": false, "error": { "code": "REFUSED" } }
```

Safe mode is on, so nothing outside the data folder changes:

```bash
call installGuard '{"companyId":"acme"}'
```

```json expect
{ "ok": false, "error": { "code": "REFUSED" } }
```

## Phase 4B: keys

Without a keychain, a passphrase protects the keys. Which protection is used, and whether the keys are open:

```bash skip
call keyProtection '{}'
call chooseKeyProtection '{"protection":"passphrase","passphrase":"a long passphrase"}'
call setSecret '{"companyId":"acme","name":"API_KEY","value":"made-up"}'
```

No answer ever has the value of a key:

```bash
call listKeys '{"companyId":"acme"}'
```

```json expect
{ "ok": true, "result": [] }
```

To try GitHub, GitLab, Jira and an agent without any account, use the sandbox. See [SANDBOX.md](SANDBOX.md).

## Phase 5: agents and terminals

A terminal needs a page or a WebSocket to be comfortable, so try this one in the browser, with the fake agent of the sandbox: `pnpm server:sandbox`. The orders it follows are in [SANDBOX.md](SANDBOX.md).

1. Start a session in two browsers at the same time. Both show the same terminal, and there is one agent.
2. Type in one. The terminal takes the size of that window.
3. Type `/lines 500` and stop the network of one browser while it writes. When it returns, nothing is missing and nothing is twice.

By hand, a session that does not exist says so:

```bash
call readSessionOutput '{"sessionId":"0b7f3a52-6c1d-4e0e-9f43-0a4b8f2f7c11"}'
```

```json expect
{ "ok": false, "error": { "code": "NOT_FOUND" } }
```

## Phase 6: the computer

What this computer has. It changes nothing:

```bash
pnpm -s server:check
```

The same for the screens:

```bash
call computerFeatures '{}'
```

```json expect
{ "ok": true, "result": { "safeMode": true } }
```

A server has no dialogs:

```bash
call pickDirectory '{"title":"Choose"}'
```

```json expect
{ "ok": false, "error": { "code": "NEEDS_INTERFACE" } }
```

These open a window on this computer, so they are for when you want to see it:

```bash skip
call openClientFolder '{"companyId":"acme","folder":"knowledge"}'
call openClientInEditor '{"companyId":"acme"}'
```

## Phase 7: other devices

With an address that is not of this computer and has no HTTPS, the server refuses to start and says why:

```bash
HATSTAND_ORIGINS=http://example.com HATSTAND_HOME=$(mktemp -d) pnpm -s server:start 2>&1 | grep -q https && echo refused
```

By a person, with a second computer and [Tailscale](https://tailscale.com):

1. Run `tailscale serve --bg 4317`. It prints the address, such as `https://desk.example.ts.net`.
2. Start the server with that address: `HATSTAND_ORIGINS=https://desk.example.ts.net pnpm server:start`.
3. In **Settings**, **Add a device**, and open the link on the second computer.
4. Remove it in **Settings** on the first one. The second one asks for a code at once.

Never open the server to the public internet.

## Phase 8: your real data

A copy of a made-up folder, compared file by file:

```bash
MADE_UP=$(mktemp -d)/data
mkdir -p "$MADE_UP/companies/acme"
echo 'A made-up file' > "$MADE_UP/companies/acme/notes.md"
pnpm -s server:backup --from "$MADE_UP" --to "$MADE_UP-copy"
diff "$MADE_UP/companies/acme/notes.md" "$MADE_UP-copy/companies/acme/notes.md"
```

**Only a person does this with real data, and never an agent.** With the app closed, and with the terminal in this repository:

1. Copy: `pnpm server:backup --from ~/.hatstand`. Keep the folder that it prints.
2. Start the server on it: `HATSTAND_HOME=~/.hatstand HATSTAND_REAL_DATA=1 pnpm server:start`. Without the copy it refuses.
3. In another terminal, bring the keys: `pnpm desktop:export-keys`. The system can ask for permission to read its keychain. It says how many keys of each client moved, and never a value. The old file stays with the name `secrets.enc.electron-backup`.
4. Look at your clients, tasks and keys in the browser. To go back, stop the server and use the copy.

If the keychain does not give the keys, write them again in the settings of each client. Rename its `secrets.enc` first.
