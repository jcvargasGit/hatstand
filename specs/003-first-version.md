# 003: The first version

The only place for the status, the scope of the first version, the order of work, and when each phase is done. How things work is in [001](001-monorepo-and-server.md) and [002](002-web-app.md).

The text that this file had before was lost. This content is new, written from what 001 and 002 announced.

## Status

| Phase | State |
| --- | --- |
| 1 to 8, W1 to W4 | Done. The tools of phase 8 were tested with made-up data only |
| The rest | Not started |

A phase changes to “Done” in the same commit that finishes it.

## What the first version is

The server and the web app on one computer, started with `pnpm server:start`, with the 127 methods working and data that is not the real one. That is phases 1 to 6, W1 and W2.

The iteration goes further and builds every phase on one branch. What needs a person is listed apart and does not stop the branch.

## Order of work

One branch. Each step ends with at least one commit, and with every check below passing.

| Step | Phase | What |
| --- | --- | --- |
| 1 | 1 | Monorepo |
| 2 | 2 | Server template |
| 3 | 3 | Data: 54 methods |
| 4 | W1 | Connection |
| 5 | 4A | Your repositories: 19 methods |
| 6 | 4B | Keys and services: 13 methods, and the sandbox |
| 7 | 5 | Agents and terminals: 19 methods |
| 8 | 6 | What used the desktop: 22 methods |
| 9 | W2 | At home in a browser |
| 10 | 7 | Other devices, in the server |
| 11 | W3 | Other devices, in the screens |
| 12 | 8 | Tools to move the real data |
| 13 | W4 | Electron as a shell |

W4 is last because the Electron app of today must keep working until then.

**After every step:** `pnpm lint`, `pnpm type-check` and `pnpm test` pass. Until W4, `pnpm test:e2e` passes too: it is how we know that the Electron app still works. From W1, `pnpm test:browser` passes.

## When each phase is done

**Automatic** stops the branch. **By a person** goes to the list at the end.

| Phase | Automatic | By a person |
| --- | --- | --- |
| 1 | The 121 test files pass in their new place, with at least the 1,822 tests of before. The Electron app builds. The import test fails with each kind of wrong import. Criteria 2 and 3 of 001 | |
| 2 | Criteria 4 to 8 of 001, and criterion 1. A right call to a method not connected answers `NOT_MIGRATED`, and a wrong one `INVALID_PARAMS` | |
| 3 | With only the network: create a client, add a task, restart the server and find both. Archive and restore a task | |
| W1 | Create a client and a task in a browser. Stop the server while writing a note: there is a message, and after starting it again the note is saved. A method not connected says so | |
| 4A | Add a folder with repositories and see what changed in one. With safe mode off and a throwaway repository, a commit with text of the knowledge of a client is blocked. The four methods are refused with safe mode on | |
| 4B | Save and check a key, and no answer, event or log contains it. The three protections work, with a stand-in for the keychain. With the keys closed, the commit check still blocks a key. In the sandbox: connect GitHub, download two repositories, bring in issues, and see a pull request of the fake agent | The keychain of the system. A real download |
| 5 | Start a session, type, read and stop it. 1,000 quick keys arrive in order. Starting one task from two devices gives one agent. Cutting the connection loses and repeats no output. All with the fake agent | A real agent |
| 6 | No method answers `NOT_MIGRATED`. `pickDirectory` and `pickFile` answer `NEEDS_INTERFACE`. A stand-in for the editor opens a repository and a document. The command that keeps the computer awake ends when the server is killed. `pnpm server:start` serves the web app | Your editor opens a repository and a document |
| W2 | Every page opens by its address. The main flows pass in Chromium. No screen mentions Electron | The main flows and every shortcut in Chrome, Firefox and Safari |
| 7 | A second test client pairs, and loses access the moment it is removed. The server refuses to start with an outside address without HTTPS | A second computer through Tailscale |
| W3 | Two browser profiles with different origins: the second pairs, hides what it cannot do, and stops when it is removed. A note changed in both asks which one to keep | The same with a real second computer |
| 8 | A backup of a made-up folder is equal to it, and a changed file is found. The server refuses the real folder without a backup. Keys sealed in the old way arrive in the server, with a stand-in for the keychain | Your real data |
| W4 | The import test forbids `apps/desktop` to import the server. The other packages install and pass their tests without it. The window opens the server, refuses other addresses, and says when there is no server | Open Electron and the browser together |

### Main flows

The flows of criterion 1 of 002:

1. Create a client with the assistant.
2. Create a task, edit it, archive it and restore it.
3. Write an idea in the backlog, and make it a task.
4. Add a repository, and see a change in it.
5. Save a key.
6. Start a session with the fake agent, type, read the answer and stop it.
7. Write a note while the server stops and starts.
8. Open a task by its address, reload, and press Back.

## Tests that use Electron today

| In `tests/e2e` | After W4 |
| --- | --- |
| The seven suites of `run.mjs`: `smoke`, `onboarding`, `workspaces`, `productivity`, `review`, `outside-changes` and `clients` | Run in the browser, in `tests/e2e/browser` |
| `task-form.mjs`, `platform.mjs`, `hidden-window.mjs` | Helpers. They move with the suites that use them |
| `packaged.mjs` | Stays, for the window |
| New: `desktop/window.mjs` | The window opens the server, refuses other addresses, and says when there is no server |

They call the app with `window.hatstand.invoke`. In the browser they use `POST /api/v1/<method>` with a token, through one helper.

`pnpm test:browser` uses the Chrome or Chromium of the computer, never with a visible window.

## CI

| Job | What |
| --- | --- |
| `checks` | Lint, types, every unit test and the build, with every package, on Linux |
| `server-only` | Installs only the server, checks that no Electron package is present, and runs its tests |
| `browser` | `pnpm test:browser`, on Linux |
| `macos` | Optional, by hand: the same as `checks`, on macOS |
| `linux` | Optional, by hand: the tests of the window of Electron |

`macos` and `linux` are optional by decision of the person, because daily work is now in the server and the browser. With the tests of the window, `linux` took 17 minutes. The test that reads the workflow changes with them.

## Documents that the work creates

| File | Phase | What it has |
| --- | --- | --- |
| `apps/server/TESTING.md` | 2 | Commands to copy for each phase, and the checks for the person. A test runs its commands |
| `apps/server/SANDBOX.md` | 4B | The tokens and what each one does, what is inside each service, the modes of the fake agent, and the tests by hand |
| `apps/web/TESTING.md` | W1 | What to try in the browser in each phase |
| `docs/architecture.md`, `docs/security.md`, `docs/getting-started.md`, `CLAUDE.md` | 1 and W4 | The new structure |

## For the person, at the end

These cannot be done by an agent without you. They do not stop the branch.

| # | Check | Phase |
| --- | --- | --- |
| 1 | Save a key with the keychain of the system | 4B |
| 2 | Connect a real GitHub or GitLab, and download a repository | 4B |
| 3 | Start a real agent and work with it | 5 |
| 4 | Open a repository and a document in your editor | 6 |
| 5 | The main flows and the shortcuts in Firefox and Safari | W2 |
| 6 | Pair a second computer through Tailscale, and remove it | 7, W3 |
| 7 | Open Electron and the browser together | W4 |
| 8 | Back up, and move the real data and the keys | 8 |
| 9 | Decide if safe mode is off by default, after number 8 | 8 |

## After the first version

Phones and tablets, notifications with the app closed, starting the server with the computer, a list of tasks that agents do one after another, and a vault such as 1Password for the keys. Each one needs its own spec.

## Decisions

| Id | Decision | By |
| --- | --- | --- |
| F1 | One iteration builds every phase on one branch | Person |
| F2 | The old “done” marks are gone: that code is not in this repository | Team |
| F3 | Each exit is automatic or by a person, and only the automatic ones stop the branch | Team |
| F4 | Phase 8 builds and tests the tools. Only the person runs them on real data | Team |
| F5 | W4 depends on phase 7 and not on phase 8 | Team |
| F6 | The phases keep their numbers, so they can be compared with the old specs. The order is the table above | Team |
| F7 | Safe mode stays on until the person turns it off | Team |
