# Architecture

Hatstand is a server and a web app. The server owns all data, keys, git, agents and terminals, and runs on the computer that has the repositories. The web app is React, and reaches the server only over the network, through one typed contract. Electron is an optional window that shows the web app.

Hatstand has no model and calls no model API. A session starts the agent CLI the person installed, such as Claude Code, in a terminal, through an adapter.

```
packages/contract   Zod schemas with inferred types, the API with its arguments, the messages, and rules both sides share
apps/server         store, keys, sessions, services, guard, trackers, agents, and how they are reached
apps/web            Today, task panel, client settings, and the connection with the server
apps/desktop        the window, and the tool that brings the keys of the old Electron app
tests/integration   tests that need more than one package
tests/e2e/browser   tests of the whole app, in a browser
tests/e2e/desktop   tests of the window
```

The reasons behind this structure, the messages and the security rules are in [the specs](../specs/001-monorepo-and-server.md). What is done is in [the first version](../specs/003-first-version.md).

## Packages

Each package imports only what its row in [the import table](../specs/001-monorepo-and-server.md#who-can-import-what) allows, and `tests/integration/boundaries.test.ts` fails and names the file when one does not. The packages share TypeScript source, so there is no build between them.

`apps/server/src/container.ts` is the composition point. It builds the store, the sessions, the review monitor and the services, and receives as ports what depends on the computer: where the keys are kept, opening files, notifications, the trash, staying awake and the network. `apps/server/src/start.ts` gives it the real ones, and the sandbox and the tests give it others.

`apps/server/src/transport` receives calls by WebSocket and by HTTP, and both go through one dispatcher: it checks the access, the arguments against the schema of the method, and that what they name exists. `apps/server/src/security` has the devices, their access and the protection of the keys.

In the web app, `lib/connection` is the only place that talks to the server. It decides what waits, what is sent again and what is lost when the connection drops. `lib/platform` says what this device can do, and no screen asks which program shows it. `lib/navigation` keeps the page in the address.

`apps/desktop` opens the address of the server and has no screens, except the one that says there is no server. Its rules are in [the web app spec](../specs/002-web-app.md#electron-as-a-shell).

`apps/server/src/services` holds the handlers of the API, one file per domain. A service receives what it needs as arguments (`ServiceContext` plus its own dependencies) so a unit test builds it from a throwaway store and fakes. `apps/server/test/services-composition.test.ts` fails if two services answer the same method.

A handler that opens something on the desktop is split in two: `services/desktop-targets.ts` chooses the folder or file and checks it belongs to the client, and `services/desktop-actions.ts` opens it through a port. To add a method, write it in `packages/contract/src/api.ts`, its arguments in `packages/contract/src/methods`, and its handler in the service of its domain. The types fail until the three agree.

## Model

- **Company** (shown as client): subdomains, projects, context, default account.
- **Task**: belongs to a company, with an optional subdomain, project and account. Its notes live next to it. A task changes company only before it starts (`Store.moveTask`); a started one stays, and `changeTaskClient` creates a copy in the other company, so sessions and branches never cross clients.
- **Epic and subtask**: a task can name another task of the same client as its epic (`parentId`), one level deep. The epic keeps the overall description and notes, and each subtask is a normal task with its own guide, session, branch and pull request. The rules are pure functions in `packages/contract/src/subtasks.ts`: the store uses them when it saves, and the web app when it offers a choice. A task whose epic no longer exists loads as a task with no epic. Deleting, closing or archiving an epic does the same to its subtasks, after a warning, and is refused while one of them has a running session (`services/tasks.ts`). A subtask changes client without its epic, and an epic with subtasks stays with its client. Only the sidebar shows the hierarchy (`TaskTree`): the Today page, the board, the backlog and the closed tasks stay flat.
- **Session**: one agent process for a task. Tasks and sessions are separate, so a task can have many sessions over time.
- **Account**: owned by the developer. The order is task, then company, then global default.

"Where I was" lives on the task, because conversations from different agents are not interchangeable.

## Adding an agent

Hatstand is agent-agnostic: an agent is a CLI on the person's computer plus an adapter. Claude Code and GitHub Copilot CLI are the two adapters today.

Implement `AgentAdapter` in `apps/server/src/core/agents`: how to launch or resume it with client context, and how it reports status. Add its type to `accountSchema`, to `adapters` in `sessions.ts`, and to `AGENT_INFO` in `packages/contract/src/agents.ts`, which holds its name, its command, and how to install it and sign in.

Some features work with Claude Code only for now, such as the subagent panel and the description suggestion (`description-suggestion.ts`).

## Session status

Each adapter gives the agent hooks that write the state to the file in `HATSTAND_STATUS_FILE`. Claude Code gets them with `--settings`, and GitHub Copilot CLI from a plugin folder of the session. The server polls that file. No file is added to the repository.

## Session modules

`SessionManager` in `sessions.ts` owns the terminals (`node-pty`), the map of running sessions, and the one-second timer of each. The rest lives next to it:

- `session-state.ts`: what the agent reports, and the saved state of the session.
- `session-copies.ts`: the copies of the code of a task, and the requests of the agent for a new one.
- `session-guide.ts`: changing the step of a guide, and the steps the agent reports done.
- `session-plan-checks.ts`: the plan checks of a session that plans the backlog.
- `session-env.ts`: the environment the agent starts with.

Polling must stay cheap, because every running session does it every second. A tick that finds nothing new reads no session file, and a change reads only the file of that session (`Store.readSession`), never all of them.

## Changes outside git

Changes reads repositories with git (`git-changes.ts`). What an agent writes anywhere else comes from two sources, joined in one file per task (`outside-changes.ts`, `run/changes/<taskId>.json`):

- **Tool writes.** A `PostToolUse` hook of each adapter adds one line per file to the activity file of the session, with the path and never the content (`agents/file-writes.ts`). They are read when Changes is asked for, so they show while the agent works.
- **Snapshots.** `session-changes.ts` takes a snapshot of the folders the session can write to when the agent starts a turn, and compares it when the turn ends (`folder-snapshot.ts`). This finds files written with shell commands, and new repositories.

A snapshot skips the repositories of the client, heavy folders, and the files Hatstand writes itself, and stops at a file limit. A path inside a repository that git already reports for the task is never listed again. The page can only open or read a path that is in the record of that task.

## Task finished

The agent reports `done` in the `## Status` section of the task notes. That is a claim and it never closes the task.

`finishedWork` in `packages/contract/src/task-finish.ts` works out at read time whether a task is ready to close. It uses the report of the agent, the pull requests, and the facts `ReviewMonitor` reads from git for each copy: whether the branch has its own commits, is in the main branch, and is clean. Code always decides over the report. An epic with an open subtask is never ready to close.

Reopening a closed task writes `in progress` in its notes, so an old report does not mark it as finished again.

## Agent environment

`buildAgentEnv` starts from a short allowlist rather than the environment of the server, then adds the keys of that client. Keys of other clients and anything else in that environment do not reach the agent.

## One-shot agent runs

Some features ask the agent one question and read its answer, with no terminal. They run `claude -p --output-format json` through `execFileRunner` in `apps/server/src/core/agent-run.ts`, which a test replaces with a fake. `packages/contract/src/agent-output.ts` reads what the run printed.

- **Improve a description** (`description-suggestion.ts`): the agent may read the knowledge, the area and the repositories of the task, and change nothing.
- **Backlog chat** (`backlog-chat.ts`): the agent answers whether work is already done, planned or in progress. It gets the tasks of one client inside the prompt and nothing else: no tool, no MCP server, no folder, no key of the client, and it starts in an empty folder. `buildTaskContext` in `packages/contract/src/backlog-chat.ts` writes that list. The tasks the answer names are matched against the real ones, so a status shown to the person always comes from the task.

## Keys

`SecretStore` in `apps/server/src/core/secrets.ts` owns two files per client. `secrets.v2.enc` holds names and values, sealed with one data key that the system keychain, a passphrase or a key file protects (`security/keyring.ts`). `keys.yaml` holds what is not secret about each key: when it was saved, a note, and the last check. Saving a new value starts that key over, so a replaced key has no old check.

The page never receives a value. It gets `KeyInfo` from `listKeys`, and works out what to show with the pure functions in `packages/contract/src/key-status.ts` and the catalog of known keys in `packages/contract/src/known-keys.ts`.

`checkKey` in `apps/server/src/core/key-check.ts` asks the provider of a token whether it works and when it expires. A call that fails with a 401 throws `KeyRejectedError`, and the caller marks the key with `noteRejectedKey`. Only a 401 marks a key: any other failure says nothing about it.

## Platforms

The server runs on macOS, and on Linux as an experiment. Windows is not supported. Keep platform checks small and close to what they guard, and pass the platform in as a value so tests can cover both.

- **The system:** `apps/server/src/platform` has the commands of each one: the keychain, opening things and staying awake. `pnpm server:check` says which ones are there.
- **Shortcuts:** `apps/web/src/lib/shortcuts.ts` uses ⌘ on macOS and Ctrl+Shift elsewhere. On Linux the window has no application menu, because Electron's default one takes Ctrl+Shift+I.
- **Installing the app:** `scripts/install-app.mjs` and `scripts/release.mjs` install the window, for macOS only.
- **Terminals:** `node-pty` ships binaries for macOS and compiles when you install on Linux.

## Sessions end with the server

Terminals are child processes of the server, so closing the browser or the window changes nothing, and stopping the server stops them. Reopening a task offers to resume the same conversation with `--resume`. A detached terminal host is future work.

## Credits

The design learned from reading these Apache-2.0 and MIT projects: [Emdash](https://github.com/generalaction/emdash) (agent capability declarations, per-project accounts, `safeStorage`), [agent-orchestrator](https://github.com/OrchestratorInc/agent-orchestrator) (agent interface, derived state) and [Mission Control](https://github.com/CiprianSpiridon/herdr-mission-control) (separating a connection from where it is used). No code was copied from them.
