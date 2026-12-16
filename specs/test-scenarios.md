# Test scenarios

Which test proves what. Every file here is created by the phase in its row. The exits of each phase are in [003](003-first-version.md#when-each-phase-is-done), and the checks by a person are in [its list](003-first-version.md#for-the-person-at-the-end).

Paths start in `apps/server/test/` unless they say otherwise. All run with `pnpm test`, except the ones in `tests/e2e/browser`, with `pnpm test:browser`.

## Server

| Id | Proves | Given, when, then | File | Phase |
| --- | --- | --- | --- | --- |
| T1 | 001 #1 | Only the server is installed. Its tests pass and no Electron package is present | CI job `server-only` | 2 |
| T2 | 001 #2, #3. 002 #2, #5 | Every source file and `package.json` follows the import table | `tests/integration/boundaries.test.ts` | 1 |
| T3 | 001 #4 | A free port and an empty folder. The server starts, answers, and on `SIGTERM` ends and releases the lock | `start.test.ts` | 2 |
| T4 | 001 #5 | Every method of the contract is called. None answers `UNKNOWN_METHOD` | `methods.test.ts` | 2 |
| T5 | 001 #6 | Each method gets a missing, a wrong and an unknown argument. Each is `INVALID_PARAMS`, and the data folder does not change | `methods.test.ts` | 2 |
| T6 | 001 #6 | A missing schema, an extra one, a wrong count and a wrong type do not compile | `packages/contract/test/methods.types.ts`, with `pnpm type-check` | 2 |
| T7 | 001 #7 | Every row of the table of origins | `origins.test.ts` | 2 |
| T8 | 001 #8 | Each command of `TESTING.md` exists and works against a throwaway server | `testing-guide.test.ts` | 2 |
| T9 | One folder, one program | A second server on the same folder is refused. A lock of a process that is gone is replaced | `lock.test.ts` | 2 |
| T10 | Settings | The real folders, also through a link, an outside origin with `http`, and a wrong port stop the start with a reason | `config.test.ts` | 2 |
| T11 | Errors | Each kind of error becomes its code, and `INTERNAL` has no path | `errors.test.ts` | 2 |
| T12 | Data | Create a client and a task, restart, and find both. Archive and restore | `data.test.ts` | 3 |
| T13 | Who receives what | Two connections of one device and one of another. `task-created` reaches only the first two | `events.test.ts` | 3 |
| T14 | Your repositories | Add a folder, change a file, and see the change | `repositories.test.ts` | 4A |
| T15 | Safe mode | The four methods are refused and nothing changes. With it off, a commit with knowledge of a client is blocked | `safe-mode.test.ts` | 4A |
| T16 | Keys are not shown | Save a key with a random value. No answer, event, log or file has it | `keys.test.ts` | 4B |
| T17 | Protections | Keychain (stand-in), passphrase and key file: save, restart, open and read. A wrong passphrase waits | `key-protection.test.ts` | 4B |
| T18 | Closed keys | The commit check still blocks the key. A session of that client answers `KEYS_LOCKED`. One of a client with no keys starts | `key-protection.test.ts`, `sessions.test.ts` | 4B |
| T19 | Sandbox | Connect, download two repositories, bring in issues, and see a pull request. An address that is not emulated is an error, also for the reviews | `sandbox.test.ts` | 4B |
| T20 | Order | 1,000 keys sent without waiting arrive in order | `sessions.test.ts` | 5 |
| T21 | One agent | Two devices start one task at the same time. There is one agent | `sessions.test.ts` | 5 |
| T22 | Reconnecting | Cut the connection while the agent writes. The text is complete and nothing is twice | `sessions.test.ts` | 5 |
| T23 | Stop does not wait | With the lane of the task busy, stopping answers at once | `lanes.test.ts` | 5 |
| T24 | Limit | Three questions: two run, one waits, and it can be cancelled | `lanes.test.ts` | 5 |
| T25 | Every method works | None answers `NOT_MIGRATED` | `methods.test.ts` | 6 |
| T26 | Opening things | A stand-in for the editor receives the path. With no desktop session there is a reason. A file outside the client is refused | `desktop-actions.test.ts` | 6 |
| T27 | Staying awake | A stand-in for the command ends within 2 seconds after the server is killed | `stay-awake.test.ts` | 6 |
| T28 | Pairing | A code works once and for 5 minutes. Five wrong ones block it. Removing a device closes its connection | `devices.test.ts` | 7 |
| T29 | Backup | The copy is equal, a changed file is found, and the real folder is refused without it | `backup.test.ts` | 8 |
| T30 | Keys of Electron | A folder with sealed keys. After the move the server reads them, and the old file is still there with another name | `tests/integration/export-keys.test.ts` | 8 |

## Web and Electron

| Id | Proves | File | Phase |
| --- | --- | --- | --- |
| T31 | The connection: its four states, reads sent again, changes not sent again | `apps/web/test/connection.test.ts`, `apps/web/test/pending-saves.test.ts` | W1 |
| T32 | 002 #3. Note, draft, key note, title and description survive a lost connection, also after leaving the screen | `apps/web/test/pending-saves.test.ts`, which is what the five use. In a browser: title and draft in `tests/e2e/browser/connection.mjs`, the note in `flows.mjs`, the description in `two-tabs.mjs` | W1 |
| T33 | The five calls that clear a field do it over the network | `tests/integration/clear-fields.test.ts` | W1 |
| T34 | 002 #4. Every page, from page to address and back, and opened by its address | `apps/web/test/page.test.ts`, `tests/e2e/browser/addresses.mjs` | W2 |
| T35 | 002 #1. The eight main flows | `tests/e2e/browser/` | W2 |
| T36 | The New task tab opens on the click, and its task is selected in the first tab | `tests/e2e/browser/new-task.mjs` | W2 |
| T37 | Another computer: pair, hidden buttons, remove, and a note changed in two places | `tests/e2e/browser/devices.mjs` | W3 |
| T39 | Two tabs, or a lost connection, never bring back an old text, create something later, or lose what is being written | `tests/e2e/browser/two-tabs.mjs`, `apps/web/test/edited-text.test.tsx` | W3 |
| T38 | 002 #5. The window: the server, other addresses, new windows, and no server | `tests/e2e/desktop/window.mjs` | W4 |

## How we know that these tests can fail

| Test | What it must catch |
| --- | --- |
| T2 | A folder of wrong files: `import type`, `import()`, `require`, a relative path that leaves the package, and a dependency in `package.json` |
| T4 | A table of methods with one missing |
| T6 | Lines with `@ts-expect-error`. The check fails if one of them compiles |
| T7 | The row that opens is in the same table, so refusing everything fails |
| T16 | The same search finds the value in a text that does have it |
| Phase 1 | The number of tests before the move is 1,822, in 121 files |

## Rules

- No test uses the real data folder, the real keychain, the real trash, the internet or a visible window.
- A test waits for something to happen, and not for a time.
- Servers in tests use port `0` and a throwaway folder.
