# Team analysis of the old specs

On 2026-12-16 five agents reviewed the old specs against the code, each with one role: architect, backend and security, front end, QA, and product. This file says what they found and what changed because of it.

The old set was `001-monorepo-and-server.md`, `001-mehtods.md`, `002-web-app.md` and an empty `003-first-version.md`.

“Checked” means that the finding was looked up in the code again before it was accepted. The rest is the judgment of the reviewer.

## Findings and changes

| # | Role | Finding | Change | Checked |
| --- | --- | --- | --- | --- |
| 1 | All | Phases 1 to 6, W1 and W2 are called done, and that code is not in this repository | Every phase is “not started”, in 003 only | Yes |
| 2 | Architect | `src/main/index.ts` builds every part, and the old spec sent all of it to `apps/desktop`. The server would have nothing that builds it | [The container](001-monorepo-and-server.md#the-container), with ports | Yes |
| 3 | Architect | What each package exports was not said, nor what the Electron app may import until W4 | [Packages](001-monorepo-and-server.md#packages), and one exception in the import table | Yes |
| 4 | Architect, QA | Scripts, tests and settings with fixed paths were not listed | [What has a fixed path today](001-monorepo-and-server.md#what-has-a-fixed-path-today) | Part |
| 5 | Architect | `HATSTAND_DEV_COPY` gives the protection of safe mode, and also turns on the update of the macOS app | Safe mode is a value of its own | Part |
| 6 | Architect, backend | Five rules need to know who called, and no method says it | [Who called](001-monorepo-and-server.md#who-called) | Yes |
| 7 | Architect, backend | Lanes were described and not listed. A lane only in `dispatch` misses `giveFeedbackToAgent`, which also starts sessions | A table, with the lane of a task inside `SessionManager` | Part |
| 8 | Backend | If closed keys read as “no keys”, the commit check is written again without them and stops blocking them | [While the keys are closed](001-monorepo-and-server.md#while-the-keys-are-closed) | Yes |
| 9 | Backend | Names of keys live only inside the sealed file, so they could not be listed while closed | Names go to `keys.yaml` | Yes |
| 10 | Backend | Moving keys out of Electron was not designed, and the new format had the same file name | A new file, and `desktop:export-keys` | Yes |
| 11 | Backend | Nothing said how an error of today becomes a code | Three rules under [Errors](001-monorepo-and-server.md#errors) | Part |
| 12 | Backend, front end | `readSessionOutput` has no position, and the old spec counted on it | An optional `from`, and `start` in the answer | Yes |
| 13 | Backend, product | “Same computer” was not defined. Behind a private network every connection looks local | It comes from the origin, and gives no permission | No |
| 14 | Backend | Some limits refuse valid input: one row in a terminal, long pasted lists, long searches | New limits in the appendix | Part |
| 15 | Backend | Ids such as `__proto__` can reach a list that is an object | Refused in `Ref` | No |
| 16 | Backend | A 4 MB message is smaller than the largest valid call | 8 MB | No |
| 17 | Front end | The old spec said three places clear a field. There are five calls, in three files | Listed in 002. Only three fields accept `null` | Yes |
| 18 | Front end | Changing every `undefined` to `null` would break optional arguments | Decision W-I | Yes |
| 19 | Front end | A tab opened after waiting for the server is blocked by the browser | It opens on the click | No |
| 20 | Front end | The window of today does not refuse to go to another address, and refuses every new window | A table of protections for the shell | Yes |
| 21 | Front end | Unsaved text lives inside the components, so it is lost when they close | `pending-saves.ts`, with a closed list of fields | No |
| 22 | Front end | The list of pages did not match the pages of `App.tsx` | A new table | No |
| 23 | Front end | The bridge could not say the state of the connection, and the shell and the platform had no type | Three types | Yes |
| 24 | Front end | Relative addresses of files break a page opened by a deep address | Absolute addresses, and rules in a header | No |
| 25 | QA | The reviews use the global `fetch`, so the sandbox would reach the internet | `fetch` is a port, and T19 tests it | Yes |
| 26 | QA | The fake agent cannot answer one question or push a change | Its modes are in the sandbox | No |
| 27 | QA, product | Some exits need a person, so one iteration could never end | Two columns in 003, and a list for the person | Yes |
| 28 | QA | Guard tests had no proof that they can fail | A section in the test scenarios | No |
| 29 | QA | New CI jobs break a test that reads the workflow | Said in 003 | No |
| 30 | Product | Pairing was promised in two phases | Until phase 7 there is only `server:token`. The end result is in 001 | Yes |
| 31 | Product | “Main flows” was not defined | Eight flows in 003 | Yes |
| 32 | Product | Choosing between two versions of a note had no trigger | `CONFLICT`, and an optional argument | Yes |
| 33 | Product | Plan, history and measurements were mixed, and some facts were in three places | One place for each fact. The history is gone | Yes |
| 34 | All | Totals by phase, the number of new methods, a file name, links, a missing error code and a missing event were wrong | Corrected: 54, 32, 19 and 22, with 9 new methods | Yes |

## What was not accepted

| Proposal | Why not |
| --- | --- |
| Remove the number of waiting tasks from the icon of the app, as a new feature | The old specs announce it, and the scope stays |
| Remember the result of each call, so a change can be sent again after a lost connection | The old specs decide that a change with no answer is not sent again, and say it to the person. It is simpler and covers the same cases |
| A new method to bring the keys of Electron and keep their dates | `setSecret` does it with no new method. Only the date and the last check are lost |
| Number the phases again by their order | They could not be compared with the old specs |
| Stop some calls after a mistake outside a call | A rule that is hard to explain, for a case nobody has seen |

## The scope, compared

| In the old specs | Now |
| --- | --- |
| Goals of 001, 1 to 8 | The same. Number 5 also counts the new methods |
| Goals of 002, 1 to 5 | The same |
| Not in this spec: new features, database, accounts, several people, phones, a new look, notifications with the app closed | The same |
| Decided by the person, 001: the folder, where the server runs, one address per method, the transport, the sandbox | S1 to S5 |
| Decided by the person, 001: the commit `start of project` before moving files | Dropped. That commit is not in this repository. The branch starts from `main` and can be undone in the same way |
| Decided by the person, 002: Electron, shared code, phones, notifications | W-A to W-D |
| 127 methods, each with a schema | The same, plus the same 9 new methods |
| Phases 1 to 8 and W1 to W4, with their exits | The same phases. Each exit is divided in automatic and by a person |
| Phase 8 gets its own short spec | Its steps are in 001, because everything is built in one iteration |
| Safe mode on until phase 8 | On until the person turns it off |

New, and not in the old specs: the event `session-size`, so the second device knows the size of a shared terminal, `draftId` in `task-created`, so only the tab that opened the form shows the task, `run` in the answer of `readSessionOutput`, so a terminal knows that the server started again, optional arguments in `readSessionOutput` and `saveTaskNote`, the codes `UNAUTHORIZED` and `CONFLICT`, and the settings `HATSTAND_HOST` and `HATSTAND_REAL_DATA`. Each one is needed for something that the old specs already announced.

## What could not be confirmed

The old specs had measurements and trials: time per call, size of the data, number of packages, and a run of the real screens in Chromium. They were made somewhere else and cannot be repeated by reading this repository, so the new specs do not use them as facts.

Removed in W4: `pnpm dev:sandbox` and its fake agent, which opened the Electron app of before. `pnpm server:sandbox` does the same and more. `pnpm dev:sync` copies to the folder of the server, because nothing opens `~/.hatstand-dev` as data any more.

## The review of the code

When everything was built, three reviewers read the branch: the server and its security, the web app and the window, and the specs against the code. What they found and was fixed:

| Area | Found | Now |
| --- | --- | --- |
| Server | A computer that changes its time zone no longer knew its own lock, so a second server could take the folder | The time of the lock is always UTC |
| Server | A key move that was cut looked like a client with fewer keys, or none, and the commit check forgot the rest | The client stays closed until the whole move ends, and every key is checked before the first is sent |
| Server | A removed device could still send for some seconds, and come back with a code it had made | Nothing of it is heard, and its codes stop working |
| Server | A strange address left a connection open, and the server could not stop well | It is answered with 400 and closed |
| Server | The folder was free while the last calls were still running | It is free only at the end, and no call starts meanwhile |
| Server | The key move trusted the file of a server that was killed, so it could send keys to another program | It checks the process that has the folder |
| Server | A socket in the folder made the backup impossible. `~/.Hatstand` avoided the protection of the real folder on a Mac. An encoded address avoided the check of the origin. A removed client left its old sealed keys | Fixed, each with a test |
| Web | A description that got old in one tab took the place of the new one | A field saves only what the person wrote in it |
| Web | Creating and starting a session with no connection finished later, by itself | It is refused at once |
| Web | Closing the page with a field open lost its text | It asks first |
| Web | Changing the client of a task moved every tab | Only the tab that did it |
| Web | After the server started again, a terminal could mix two sessions, and had the wrong size | It is filled again, with its size |
| Web | Pairing again lost what was waiting, and a lost answer made two drafts | Both are kept as one |
| Specs | A folder with only the server could not run `pnpm server:start`, and `pnpm dev:sync` copied to a folder nothing opens | Both work |
| Tests | Some rows of the scenarios promised more than their tests did | The tests were added, or the row says what is proven |

A fourth reviewer read only these fixes. A text that the server refuses now stays in its field, a form that is emptied leaves the backlog again, and the page also asks before closing after a refused save.

A call that was already running when the server stops is not waited for after the connections close. It ends with the process.
