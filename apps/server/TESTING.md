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
