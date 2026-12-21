# 001: Monorepo and server

This spec covers the folders of the monorepo, the contract that both sides share, and the server.

| For | Read |
| --- | --- |
| Status, scope of the first version, order of work, when each phase is done | [003](003-first-version.md) |
| Every method with its arguments and phase | [001-methods.md](001-methods.md) |
| The screens, and Electron as a window | [002](002-web-app.md) |
| Which test proves what | [test-scenarios.md](test-scenarios.md) |
| Why the specs changed | [team-analysis.md](team-analysis.md) |

Each fact is written in one place only. If two documents disagree, the one in this table wins for its topic.

## What we want

Hatstand is one Electron app today. This same folder becomes a monorepo with two applications:

- **Server:** owns the data, keys, git, agents and terminals. It starts alone.
- **Web:** the interface, in any browser. It talks to the server only over the network.

The server runs on the computer that has the repositories and the agents. **Only the web app can be on another computer.** Electron becomes another way to open the web app.

### Done when

| # | Goal | How we check it |
| --- | --- | --- |
| 1 | The server runs without Electron | It installs, starts and passes its tests with no Electron package present |
| 2 | No file of `apps/server` or `packages/contract` imports Electron | A test fails and names the file |
| 3 | `apps/web` imports nothing from `apps/server` | The same test. Shared code comes from `packages/contract` |
| 4 | One command starts the server | `pnpm server:start` |
| 5 | Every method is reachable over the network | A test calls all 127, and the new ones, and fails if one is missing |
| 6 | Every method has an argument schema | TypeScript does not compile without it, and a test sends wrong arguments to each one |
| 7 | A connection from an unauthorized origin is refused | A test tries each kind of bad origin and expects a refusal before the connection opens |
| 8 | The person can test it | `apps/server/TESTING.md` (created in phase 2), with commands to copy |

### Not in this spec

The screens, which are in 002. New features, a database, user accounts, or several people sharing one server.

## Problems to solve

1. **Arguments are hardly checked.** `setSecret` and `createPlaybook` can write outside the data folder when the client id has `../`. A number saved as a key makes every key of that client unreadable.
2. **JSON loses “clear this field”.** The interface clears a field by sending `undefined`, and JSON drops it.
3. **Separate HTTP calls arrive in any order.** The terminal sends one call per key.
4. **Whoever reaches the server can run commands.** That is what the app is for.
5. **The server cannot read the saved keys.** Electron sealed them with `safeStorage`.
6. **Two programs cannot share a data folder.** Hatstand marks every session as stopped when it starts.
7. **A service does not know who called.** Events go to every window, and some must go to one device.

## Folders

```
apps/
├── server/
│   ├── TESTING.md  SANDBOX.md
│   ├── scripts/postinstall.mjs   node-pty
│   ├── sandbox/                  the stand-ins for what is outside
│   ├── src/
│   │   ├── main.ts               starts and stops the process
│   │   ├── config.ts             reads and checks the settings
│   │   ├── container.ts          builds and connects the parts
│   │   ├── cli/                  token, pair, devices, check, backup
│   │   ├── transport/            WebSocket, HTTP, and dispatch
│   │   ├── security/             origins, devices, tokens, tickets
│   │   ├── platform/             what Electron did: keys, trash, open, stay awake
│   │   ├── services/             src/main/services of today
│   │   └── core/                 the rest of src/main of today
│   └── test/
├── web/                          see 002
└── desktop/                      the only place with Electron. See 002
packages/contract/src/            src/shared of today, and:
├── methods/                      the argument schema of each method
├── protocol.ts                   the messages of the WebSocket
├── connection.ts                 the states of a connection
└── shell.ts                      what a shell can offer to the web app
tests/
├── integration/                  tests that need more than one package, and the import test
└── e2e/
```

### Packages

- Names: `@hatstand/contract`, `@hatstand/server`, `@hatstand/web`, `@hatstand/desktop`. They depend on each other with `workspace:*` and share TypeScript source, with no build step between them.
- `@hatstand/contract` exports `./*` as `./src/*.ts`. `@hatstand/server` exports nothing.
- `pnpm-workspace.yaml` lists `apps/*` and `packages/*`.
- `tsconfig.base.json` holds the common rules. Each package has its own: contract with no Node and no DOM types, server with Node, web with DOM, desktop with both.

### Who can import what

| | `contract` | `server` | `web` | Electron |
| --- | --- | --- | --- | --- |
| `packages/contract` | | No | No | **No** |
| `apps/server` | Yes | | No | **No** |
| `apps/web` | Yes | **No** | | **No** |
| `apps/desktop` | Yes | **No** | **No** | Yes |
| `tests/` | Yes | Yes | Yes | Only in `tests/e2e` |

Nothing imports from `tests/`, except other tests. `tests/integration/boundaries.test.ts` reads the imports of every source file with TypeScript (`import`, `import type`, `import()`, `require`, and relative paths that leave the package) and the dependencies in each `package.json`.

### Where the code of today goes

| Today | Goes to |
| --- | --- |
| `src/shared` | `packages/contract/src` |
| `src/renderer` | `apps/web` |
| `src/main/services` | `apps/server/src/services` |
| `src/main/index.ts` | Split. Building the parts goes to `apps/server/src/container.ts`. Windows, menu, dialogs and IPC go to `apps/desktop` |
| `src/main/windows.ts`, `src/preload` | `apps/desktop` |
| The rest of `src/main` | `apps/server/src/core` |
| `tests/helpers` | `apps/server/test/helpers` |
| `tests/unit` | Next to what they test: 53 in server, 47 in web, 7 in contract, 14 in `tests/integration` |

The 14 of `tests/integration` are the ten that import both the interface and the main process (`active-folders`, `client-projects`, `closed-work`, `control-repos`, `platform-support`, `productivity`, `task-flow`, `task-review`, `task-view`, `workspaces`), plus `ci-workflow`, `dev-copy`, `release` and `new-task-flow`, which read scripts or the Electron window.

### What has a fixed path today

Phase 1 changes each of these:

| File | Change |
| --- | --- |
| `scripts/postinstall.mjs` | Split: node-pty in `apps/server/scripts`, the Electron download in `apps/desktop/scripts`. Installing only the server never looks for Electron |
| `electron.vite.config.ts`, `electron-builder.yml` | Move to `apps/desktop`. Entries are named, the interface is read from `../web`, and the workspace packages are bundled |
| `scripts/install-app.mjs`, `scripts/release.mjs`, `scripts/dev.mjs`, `scripts/dev-sandbox.mjs` | Run Electron through `@hatstand/desktop`. W4 removes the last one, because `pnpm server:sandbox` does its work |
| `release.ts` | Receives the root of the repository, and not the folder of the app |
| `tests/e2e/run.mjs` and its suites | Start `apps/desktop` |
| `vitest.config.mts`, `tsconfig.json`, `.oxlintrc.json`, `.github/workflows`, `CLAUDE.md`, `docs/` | New folders |

## The container

`createHatstand(ports)` in `apps/server/src/container.ts` builds the store, the keys, the sessions, the reviews and the services. It returns the API, `start()` and `stop()`. Nothing else builds them.

What depends on where Hatstand runs arrives as **ports**:

| Port | In the Electron app of before | In the server |
| --- | --- | --- |
| `cipher` | `safeStorage` | [Protecting the keys](#protecting-the-keys) |
| `trash` | `shell.trashItem` | The `trash` library |
| `openPath`, `openLink` | `shell` | `open` on macOS, `xdg-open` on Linux |
| `pick` | A dialog | Answers `NEEDS_INTERFACE` |
| `newTaskWindows` | A window | Removed in W4. The page opens a tab |
| `notify` | `Notification` | The `notification` event |
| `stayAwake` | `powerSaveBlocker` | `caffeinate`, `systemd-inhibit` |
| `emit` | Every window | [Who receives each event](#who-receives-each-event) |
| `fetch` | The real one | The real one, or the sandbox |
| `safeMode` | On in a development copy | `HATSTAND_SAFE_MODE` |
| `installedApp` | The packaged app | None, so there is nothing to update |

Until W4, the Electron app and the server used the same container, so a method behaved the same in both. `ReviewMonitor` receives `fetch` from here: today it uses the global one, and the sandbox would reach the internet.

## Transport

One WebSocket carries calls and events. HTTP is a second door with the same rules, for `curl`, scripts and tests. The web app uses only the WebSocket.

```
WebSocket ─┐
           ├─► dispatch(method, args, caller) ─► check arguments ─► service
HTTP ──────┘
```

| Address | What it does |
| --- | --- |
| `POST /api/v1/<method>` | Calls a method. Needs the token |
| `POST /api/auth/pair` | Changes a pairing code for a token |
| `POST /api/auth/ticket` | Changes a token for a ticket |
| `GET /api/socket?ticket=…` | Opens the WebSocket |
| `GET /docs` | A page to read and try every method. Public, and its calls need the token |
| Any other `GET` outside `/api` | The web app |

### Messages

```jsonc
// web → server
{ "type": "call", "id": 7, "method": "createArea", "args": { "companyId": "acme", "name": "Payments" } }
{ "type": "unwatch" }

// server → web
{ "type": "welcome", "version": "0.1.0+3f2a91c", "local": true }
{ "type": "result", "id": 7, "ok": true, "result": { "id": "…", "name": "Payments" } }
{ "type": "result", "id": 8, "ok": false, "error": { "code": "INVALID_PARAMS", "message": "…", "issues": [{ "path": "name", "message": "…" }] } }
{ "type": "event", "event": "state-changed", "payload": null }
```

`welcome` is always the first message. `version` changes with every build of the web app, so the page knows when to ask for a reload. `local` says whether the page was opened at an address of this same computer. HTTP answers with the same `ok`, `result` and `error` fields.

### Errors

| Code | HTTP | Meaning |
| --- | --- | --- |
| `INVALID_PARAMS` | 400 | An argument is missing, wrong or unknown. Nothing ran |
| `UNAUTHORIZED` | 401 | No token, or one that was removed |
| `UNKNOWN_METHOD`, `NOT_FOUND` | 404 | No such method, client, task, session or guide |
| `REFUSED` | 409. For the door it is 403 (another site) or 429 (too many wrong codes) | Hatstand said no, with the message the screens show today |
| `CONFLICT` | 409 | The text changed in another place since you read it. Nothing was written |
| `KEYS_LOCKED` | 423 | The call needs a key and the keys are closed. Nothing ran |
| `NOT_MIGRATED` | 501 | The arguments are right, and the method is not connected yet. None is left after phase 6 |
| `NEEDS_INTERFACE` | 501 | Only a screen can do this, such as a file dialog |
| `INTERNAL` | 500 | A bug. It has an `incident` number to find in the log, and never an internal path |

How an error of a service becomes one of these:

- A plain `Error` is `REFUSED` with its message. The services of today write those messages for the person.
- An error of the system (it has `code`, `errno` or `syscall`), of Zod, or of the language (`TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`) is `INTERNAL`.
- A client, task, session or guide that does not exist is found by `dispatch` before the call runs.

### Order

On one connection, the service of message N is called before the service of message N+1. So `dispatch` waits for nothing before it calls the service, except for the methods with a lane. The checks that come first (arguments, `NOT_FOUND`) are synchronous.

### Who called

`dispatch` runs each call inside an `AsyncLocalStorage` with `{ deviceId, connectionId, local }`. The services do not change: `emit` and the container read it.

### Who receives each event

| Event | Who |
| --- | --- |
| `state-changed` | Every connection. `dispatch` sends it after every call that changes something, so no service can forget it. A short list in `dispatch.ts` sends none: typing, the questions to an agent, opening things, and saving a draft as it is written |
| `clone-progress` | Every connection |
| `notification` (new): `{ id, title, body, taskId? }` | Every connection. Sent when a session starts waiting for the person, and for the news of a review |
| `task-created` | Every connection of the device that made the call |
| `session-data` | The connections that read the output of that terminal, until they send `unwatch` or close |
| `session-size` (new): `{ sessionId, cols, rows }` | The same connections as `session-data`, when the terminal changes its size |

### Keeping the connection healthy

| Situation | What the server does |
| --- | --- |
| A device disappears without closing | A ping every 30 seconds. Two without an answer close the connection |
| A device is too slow to read | With more than 8 MB waiting, it closes that connection. The device connects again and catches up |
| A message is too large | Over 8 MB is refused. The largest valid call is one million characters, which can grow when written as JSON |
| A device leaves while an agent or a slow call is running | They continue |
| A device comes back | `readSessionOutput(sessionId, from)` gives the text after the position `from`. If that text is no longer kept, `start` is not `from`, and the page clears its terminal first |

Positions count characters as JavaScript does, as today. Messages over 1 KB are compressed.

### Terminals on more than one device

- A terminal has one size. It follows the connection that typed last. Until someone types, it follows the last one that asked. Only that page answers what the agent asks the terminal itself, because every page would answer.
- Starting a task that already runs gives back the running session.
- Questions to an agent belong to a device: the server adds the device to the key of the question and of its cancel. A new question takes the place of the one before in the same place of the same device.

### Three small queues

No queue system such as Redis or BullMQ: there is one server, and most calls have a person waiting. These live in memory.

| Queue | Rule |
| --- | --- |
| **Lane** | Calls about the same thing go one at a time. The table is below |
| **Limit** | At most 2 one-question agent runs at once (`askBacklogChat`, `suggestDescription`). The others wait, and can be cancelled while they wait |
| **Join** | Several `state-changed` within 50 ms become one, for each connection |

| Lane | Alone | Together with others of its kind |
| --- | --- | --- |
| One task | Starting or resuming its session, from any method, `changeTaskClient`, `removeTaskCopies`, `deleteTask` | |
| One client | `removeClient`, `installGuard` | Everything in the lane of one of its tasks, and downloads |
| Git identity | `applyGitIdentity` | |

- The lane of a task is inside `SessionManager` for starting and resuming, because `giveFeedbackToAgent` starts sessions too.
- A second download of the same client is refused, as today. It does not wait.
- **Typing, stopping and cancelling never enter a queue.**

## Argument schemas

Arguments have names and an order:

```ts
export const methods = defineMethods({
  getSnapshot: read(),
  createArea: write(arg('companyId', clientId), arg('name', text(1, 100))),
  setGuideNewTasks: write(arg('enabled', z.boolean())),
});
```

The screens keep calling `api.createArea('acme', 'Payments')`. The network carries `{ "companyId": "acme", "name": "Payments" }`. `read` and `write` say whether the web app may send the call again after losing the connection.

What protects it:

1. **TypeScript** refuses a method without a schema, a schema without a method, a wrong number of arguments, or a type that does not match `HatstandApi`.
2. **A test** compares the names and their order with `HatstandApi`.
3. **The server** refuses to run a method that has no schema.
4. **A test** sends wrong arguments to every method, and checks that nothing is written to disk.

Rules:

- Reuse the Zod schemas that exist. The limits are in [001-methods.md](001-methods.md#rules-for-arguments).
- As a second barrier, `dataPaths` refuses a client or task path that ends outside its folder.
- Unknown arguments are refused. Unknown fields inside a bigger object are ignored, as today.
- In `updateTask`, `null` clears `archivedAt`, `boardLane` or `type`, the three fields that the screens clear with `undefined` today. A missing field is left alone. `null` is never written to disk.
- The checks inside the services stay. They know what a schema cannot, such as “this file belongs to this client”.
- New methods are part of `HatstandApi` and the container answers them.

## Security

Two questions, and both are needed. **Where does this connection come from?** The origin stops other web pages. **Who is it?** The token stops everything else. Any program can write the origin it wants, so the origin alone is not enough.

### Where it comes from

Checked before the connection opens, in this order:

| Check | If it fails |
| --- | --- |
| `Host` is one of our addresses | 421 |
| `Origin` is exactly one of the allowed ones | 403 |
| The ticket is valid | 401 |

- The allowed origins are `http://127.0.0.1:<port>`, `http://localhost:<port>` and the ones in `HATSTAND_ORIGINS`. They are compared whole: protocol, name and port. There are no wildcards. The allowed hosts are the ones of those origins.
- `Host` is checked for every request, also for the page itself.
- Over HTTP, every call needs `Authorization: Bearer …` and `Content-Type: application/json`. With an `Origin`, it must be an allowed one. A call with no origin is accepted only with a token, because `curl` does not send one.
- Only an allowed origin gets an answer to a preflight, and never with credentials.

| Case, with a valid ticket unless it says otherwise | Result |
| --- | --- |
| Another web site | 403 |
| The same computer, another port | 403 |
| A name that starts like ours | 403 |
| `https` instead of `http` | 403 |
| `null`, as a hidden frame sends | 403 |
| No origin | 403 |
| Right origin, unknown `Host` | 421 |
| Right origin, no ticket | 401 |
| Right origin, a ticket already used, or older than 30 seconds | 401 |
| Right origin and a new ticket | Opens |

### Who it is

1. **Pair a device, once.** `pnpm server:start` prints a link with a code. It works one time, for 5 minutes. `pnpm server:pair` prints a new one. The code goes after `#`, so it never reaches a log.
2. **The device gets its own token.** The server keeps only its hash, with a name and the last time it was used, in `server/devices.json` of the data folder.
3. **To connect, the device asks for a ticket.** It works one time, for 30 seconds. A browser cannot send a token when it opens a WebSocket, and a token in an address could end in a log.
4. **A device can be removed**, and its connections close at once. One not used in 30 days is removed.

Five wrong codes in a minute block pairing for a minute. The token is never in a cookie, because cookies are shared between ports.

The commands of the terminal (`server:pair`, `server:token`, `server:devices`) talk to the running server with a token that changes at each start. It is in `run/server.json` of the data folder, readable only by the user.

### Which computer a page is on

A page is **local** when its origin is `127.0.0.1` or `localhost`. The address of the socket says nothing, because a private network and a tunnel also arrive from this computer. `local` only decides what the screens hide. **It never gives a permission.** Through an SSH tunnel a page looks local, and its buttons open things on the computer of the server.

### Using it from another computer

The server listens on `127.0.0.1`.

| Way | When |
| --- | --- |
| **Tailscale** (recommended) | A private network between your devices, with HTTPS. The server keeps listening only locally |
| An SSH tunnel | With nothing to install |
| Your own proxy with a certificate | If you already have one |

The address goes in `HATSTAND_ORIGINS`. An origin that is not of this computer must be `https`, and `HATSTAND_HOST` can be other than this computer only with one of those. Otherwise the server **refuses to start**. It always listens at `127.0.0.1` too, for the commands of the terminal. It is never to be opened to the public internet.

### Other measures

- The log has the method, the result and the time. Never the arguments. No method returns the value of a key.
- Agents never receive a token in their environment. The list of what they receive does not change.
- The headers of the page are in 002.

**Limits to accept.** A paired device can do everything the person can, including running commands. An agent runs as the user, so a hostile one could read the files of Hatstand, or run `pnpm server:token`. Hatstand prevents accidents, and is not a barrier against a hostile agent.

## What replaces Electron

| Electron did | Now |
| --- | --- |
| Choose a folder or a file | The new method `listFolder`, which gives names and kinds, never content |
| Import an `.env` file | `importEnvFile` receives the text of the file |
| The New task window | A tab. The server keeps the draft in a file. At start and every hour it deletes the ones not touched in 24 hours |
| Ask before quitting | Not needed. The sessions are closed and can be resumed |
| Refresh the commit check when the window gets focus | The new method `refreshProtection` |

### Opening things on the computer

Everything done today with local files stays: the server opens repositories, folders, documents and notes in the editor of the person, or in the app of the system. The code is shared with the Electron app in `services/desktop-actions.ts`.

- The window opens on the computer of the server, also when the button was pressed on another one. 002 hides those buttons there.
- With no desktop session (over SSH, or as a system service) those methods answer `REFUSED` with that reason.

### Adapting to each computer

The server looks at the computer when it starts. What is missing turns off only what needs it, and the screen says why.

| It looks for | Without it |
| --- | --- |
| A keychain | A passphrase, or a key file |
| A desktop session | The buttons that open something say why they do not work |
| An editor | Folders open in the file browser |
| Claude Code or Copilot | How to install it |
| Git | How to install it |

`pnpm server:check` shows the list and changes nothing. `computerFeatures` gives the same list to the screens.

### Staying awake

`caffeinate -di -w <pid>` on macOS. On Linux, `systemd-inhibit --what=idle:sleep` around a command that waits for the server to end. Both stop when the server is killed. Some Linux desktops still lock the screen by themselves.

### Starting and stopping

- A wrong setting stops the start, with the reason.
- `run/server.lock` is created when the server starts, with its process and start time. A second server on the same folder refuses to start. A lock whose process is gone is replaced.
- On `SIGINT` or `SIGTERM`: stop listening, stop the reviews, the sign-ins and the one-question runs, close the sessions, let the computer sleep, close the connections, release the lock. So a page still hears how its sessions ended. It takes 10 seconds at most, and a second signal ends it at once.
- A mistake outside a call is written in the log, and the server goes on, because one mistake must not stop the agents that work.

## Protecting the keys

A random **data key** encrypts the keys of every client, with AES-256-GCM. What changes between computers is only what protects that data key, so moving to another protection does not touch the keys.

| Protection | For | The person does |
| --- | --- | --- |
| **System keychain** | A macOS or Linux desktop | Nothing |
| **Passphrase** | Any computer, also with no keychain | Writes it in the browser each time the server starts |
| **Key file** (`HATSTAND_KEY_FILE`) | A server that starts alone | Says where the file is |

- **The first time:** the key file if there is one, then a keychain that works, then a passphrase. A keychain works when it saves and gives back something made up.
- **It never changes by itself.** If the protection is gone, the keys stay closed and the screen says so.
- The keychain is reached with the tools of the system: `security` on macOS, with the value sent by standard input, and `secret-tool` on Linux, which only talks to a real secret service.
- A passphrase has 12 characters or more. It becomes a key with scrypt (`N=2^17, r=8, p=1`, 256 MB allowed). After five wrong ones the wait doubles, up to 5 minutes. It is never saved and cannot be recovered.
- A key file is outside the data folder, and only the user can read it.
- A fixed password in the code and a variable with the key are not options.

### Files

| File | Holds |
| --- | --- |
| `server/key.json` | Which protection is used, and the data key sealed by it |
| `companies/<id>/secrets.v2.enc` | The keys of one client. Each write has a new nonce. The id of the client is authenticated, so a file copied to another client does not open |
| `companies/<id>/keys.yaml` | What is not secret, as today. From now on it has the name of every key |

`secrets.enc`, the file of Electron, is never changed by the server. While a client has that file it counts as closed, with the message that its keys must be brought over, also when part of them already arrived.

A damaged file is an error and is left as it is.

### While the keys are closed

- Reading a key throws `KEYS_LOCKED`. It never gives an empty list, because an empty list would look like “this client has no keys”.
- Names, dates and notes can be read, from `keys.yaml`.
- **The commit check keeps its last fingerprints**, and is refreshed when the keys open. It is never written again without the keys.
- A session of a client that has keys does not start: it answers `KEYS_LOCKED`. One of a client with no keys starts.
- The reviews skip those clients.
- Everything else works.

## Safe mode

A few methods change things on the computer outside the data folder. With safe mode on they answer `REFUSED`, and the screen says why:

| Method | What it changes |
| --- | --- |
| `installGuard` | Adds a check to the commits of real repositories |
| `applyGitIdentity` | Changes `~/.gitconfig` |
| `createPlanningRepo` | Creates a repository in the chosen folder |
| `trashBlockedFolder` | Moves a folder to the trash |

It is on unless `HATSTAND_SAFE_MODE=off`, which is for one run. Downloads and `resetClientFolder` work, because they only add a new folder. It also leaves the commit check of other repositories where it is, when a client is removed or a repository stops being one for work. **It does not limit an agent.**

Safe mode is a value in the context of the services, and not `HATSTAND_DEV_COPY`: that variable also turns on the update of the macOS app.

## The sandbox

`pnpm server:sandbox` starts the server with everything outside replaced by a stand-in on this computer. It needs no internet, no account and no real key.

| Outside | In the sandbox |
| --- | --- |
| GitHub, GitLab and Jira | Emulated inside the server, with made-up repositories, issues and pull requests |
| Downloading a repository | Real git, from made-up repositories on this computer. A `git` placed first on the path sends the known hosts there, and closes every other way out |
| Claude Code | A fake agent. It can echo, answer one question, write files, sign in, and push a change |
| The data | A made-up client, in a temporary folder |
| The keychain | Never used. The sandbox uses a key file |

The code of Hatstand does not know: it receives another `fetch` and another path. An address that is not emulated is an error. What happens depends on the token: `sandbox-good`, `sandbox-expired`, `sandbox-slow`, `sandbox-forbidden` and `sandbox-short`. `apps/server/SANDBOX.md` (created in phase 4B) has the whole list.

It proves that our code is right for the answers we expect, and not that GitHub answers like that. So one real test stays in the checks for the person.

## Commands and settings

| Command | What it does |
| --- | --- |
| `pnpm server:start` | **Starts everything.** It builds the web app and gives it to the browser |
| `pnpm hatstand` | The same, and opens the page in a window with no tabs, or in the default browser. If the server is already running, it only opens the page |
| `pnpm server:pair`, `pnpm server:devices` | Add, list and remove devices |
| `pnpm server:token` | Gives a token, to test by hand. It finds which server is running, the normal one or the sandbox, and if there is none it says where it looked |
| `pnpm server:check` | Shows what this computer has |
| `pnpm server:sandbox` | Starts the sandbox |
| `pnpm server:backup` | Makes a checked copy of a data folder |
| `pnpm web` | Develops the web app |
| `pnpm dev` | Opens the window, for a server that is running |
| `pnpm test`, `pnpm lint`, `pnpm type-check`, `pnpm test:browser` | Check everything |

`pnpm server` alone does not work: pnpm has a command with that name. Only the server is installed with `pnpm install --filter @hatstand/server...`.

| Setting | Default | |
| --- | --- | --- |
| `HATSTAND_HOME` | `~/.hatstand-server-dev` | The data folder |
| `HATSTAND_HOST` | `127.0.0.1` | |
| `HATSTAND_PORT` | `4317`, and `4318` for the sandbox | `0` takes a free one |
| `HATSTAND_ORIGINS` | None | Separated by commas |
| `HATSTAND_SAFE_MODE` | `on` | |
| `HATSTAND_KEY_FILE` | None | |
| `HATSTAND_REAL_DATA` | None | `1` lets the server use `~/.hatstand`, after a checked backup |
| `HATSTAND_BROWSER` | Automatic | Where `pnpm hatstand` opens the page. `default` is a tab of the default browser, and a full path is a browser based on Chromium |
| `HATSTAND_ENV_FILE` | `.env.local` | The file with these settings. `open`, `start`, `token`, `pair`, `devices` and `check` read it. A terminal with its own `HATSTAND_HOME` ignores it |

The server refuses `~/.hatstand-dev`, and `~/.hatstand` without `HATSTAND_REAL_DATA=1`, also through a link. Any other folder outside a repository is accepted.

**Tools:** Fastify for HTTP, `ws` for the WebSocket (it lets us refuse before the connection opens), `tsx` to run without a build step, and `trash`. Zod, Vitest and `node-pty` stay.

## The real data

The server takes over `~/.hatstand` in the same place, so the commit checks installed in repositories still find their script.

1. `pnpm server:backup --from <folder>` copies the folder, with `worktrees/`, which can hold work not saved in git. It compares every file and leaves a record of the copy. It refuses while a program holds the lock.
2. The server accepts the real folder only with `HATSTAND_REAL_DATA=1` and that record. The copy must be in its place the first time. After that it can be moved.
3. `pnpm desktop:export-keys` opens the keys of Electron without a window, checks them all, and sends each one to the running server with `setSecret`, which the server accepts then only from the terminal. The old file ends as `secrets.enc.electron-backup`. Until then the client stays closed, so a move that was cut can run again. The notes stay. The date of each key is the one of the move, and its last check starts over. The other way is to paste the keys again.

The `productName` in `apps/desktop/package.json` stays `hatstand`, because the keychain keeps its key under that name.

The app already installed does not know about the lock, so it must be closed first. **An agent never runs these steps on the real folder.** They are tested with a made-up one.

## Risks

| Risk | What we do |
| --- | --- |
| The move breaks something quietly | The logic does not change, its tests move with it, and the number of tests is compared before and after |
| The server damages real data | Another folder, a lock, and a checked backup |
| A rule is too strict and refuses something valid | The limits were compared with what the screens send. The browser tests use the real screens |
| Two devices edit the same client | The last one to save wins, as with two windows today. Only the note of a task asks, as 002 says |
| A slow operation delays the others | Same as today |

## Decisions

“Person” means it was decided by the person and a review cannot change it. “Team” means the review chose it. [team-analysis.md](team-analysis.md) has the reasons for what changed.

| Id | Decision | By |
| --- | --- | --- |
| S1 | The monorepo lives in this same folder | Person |
| S2 | The server runs with the repositories and agents. Only the client can be elsewhere | Person |
| S3 | One address per method | Person |
| S4 | WebSocket for calls and events, HTTP as a second door | Person |
| S5 | A sandbox emulates GitHub, GitLab and Jira | Person |
| S6 | Named arguments, in order, compared with `HatstandApi` | Team |
| S7 | Origin, then ticket, with a token for each device | Team |
| S8 | Tailscale for other computers | Team |
| S9 | Three small queues in memory, with a table of lanes | Team |
| S10 | Keychain, passphrase or key file, around one data key | Team |
| S11 | One container with ports, used by Electron and by the server | Team |
| S12 | Who called travels with the call, and the services do not change | Team |
| S13 | Closed keys are an error and never an empty list | Team |
| S14 | The keys of the server have their own file, and the one of Electron is not changed | Team |
| S15 | The keychain is reached with the tools of the system, with no library to compile | Team |
| S16 | `local` comes from the origin and gives no permission | Team |
