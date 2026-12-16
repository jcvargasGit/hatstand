# 001 appendix: every method and where it goes

Goes with [001-monorepo-and-server.md](001-monorepo-and-server.md). Read that first.

All 127 methods of `HatstandApi` (`src/shared/api.ts` today, `packages/contract/src/api.ts` after phase 1), each listed once, and the 9 new ones. Each one is called over the WebSocket, or with `POST /api/v1/<method>`, with the arguments below as a JSON object.

| Phase | Methods | What it covers |
| --- | --- | --- |
| 3 | 54 | Data: clients, tasks, backlog, guides, files, preferences |
| 4 | 32 | Keys, git, repositories, commit protection, trackers. 19 in 4A and 13 in 4B |
| 5 | 19 | Agents, terminals and reviews |
| 6 | 22 | What used the desktop |
| **Total** | **127** | |

## Rules for arguments

| Name | Rule | Why |
| --- | --- | --- |
| ClientId | `^[a-z0-9][a-z0-9-]*$`, max 100 | It becomes a folder name. This rule stops `../`. |
| TaskId | `^[A-Za-z0-9_-]+$`, max 100 | It becomes a file name. |
| SessionId | UUID | It becomes a file name. |
| Ref | Text 1–200, no `/`, `\` or control characters | An id that is only looked up in a list: area, repository, account or guide. `__proto__`, `constructor` and `prototype` are refused, because some lists are objects. |
| AbsPath | Starts with `/`, max 4,096, no control characters | A path on the computer of the server. Each method still does its own checks. |
| UserPath | Text 1–4,096, no control characters | A path a person typed. It may start with `~/` or have quotes, and the method turns it into a full path. |
| RelPath | No `..` part, does not start with `/`, max 4,096 | A path inside a repository. |
| FileName | One name, no `/` or `..`, max 255 | |

Names in `code` ending in `Schema` already exist in `src/shared`, and move to `packages/contract`. Unknown arguments are refused, so a typing mistake is noticed.

**Repeat** says whether the web app may send the call again by itself after losing the connection. “No” means it changes something, so sending it twice could do it twice.

Before phase 3, check the ids of existing clients against ClientId. The app only creates ids like this, but a person can rename a folder by hand.

## Phase 3: data

### Workspace and search

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `getSnapshot` | `workspace.ts` | None | Yes | Main read of the app. Returns absolute paths of this computer. |
| `searchEverything` | `workspace.ts` | `query`: text. The first 200 characters are used | Yes | The search box has no limit, so a long text is cut and not refused. Stops by itself after 1.5 s and answers `partial`. |

### Clients and areas

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `createCompany` | `clients.ts` | `name`: text 1–100<br>`color`: `#rrggbb`<br>`origin`: `scratch` or `existing`, optional | No | **No check today:** a number crashes it. |
| `saveCompany` | `clients.ts` | `company`: `companySchema`, with `id` as ClientId | No | Replaces the whole client. An unknown `id` creates one: refuse it. Can turn on `skipPermissions`. |
| `setClientPhoto` | `clients.ts` | `companyId`: ClientId<br>`link`: `https://` link, max 2,048 | No | Downloads from the internet, 5 MB limit already there. |
| `removeClientPhoto` | `clients.ts` | `companyId`: ClientId | No |  |
| `readClientPhoto` | `clients.ts` | `companyId`: ClientId | Yes | Returns a data URL. **Looks outside the data folder today.** |
| `resetClientFolder` | `clients.ts` | `companyId`: ClientId | No | Creates a folder. |
| `archiveClient` | `clients.ts` | `companyId`: ClientId | No | Refused with a live session. |
| `restoreClient` | `clients.ts` | `companyId`: ClientId | No |  |
| `removeClient` | `clients.ts` | `companyId`: ClientId<br>`deleteFiles`: true or false | No | **Deletes files** when `deleteFiles` is true. Must be a real boolean. |
| `createArea` | `clients.ts` | `companyId`: ClientId<br>`name`: text 1–100 | No |  |
| `deleteArea` | `clients.ts` | `companyId`: ClientId<br>`areaId`: Ref | No | **Deletes the folder of the area.** |

### Tasks and notes

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `createTask` | `tasks.ts` | `input`: `newTaskSchema` | No |  |
| `makeTask` | `tasks.ts` | `taskId`: TaskId<br>`setup`: `taskSetupSchema` | No |  |
| `saveTaskDraft` | `tasks.ts` | `draftId`: TaskId or null<br>`form`: `newTaskDraftSchema` | No |  |
| `updateTask` | `tasks.ts` | `taskId`: TaskId<br>`patch`: `taskPatchSchema` | No | `null` clears `archivedAt`, `boardLane` or `type`. |
| `changeTaskClient` | `tasks.ts` | `taskId`: TaskId<br>`companyId`: ClientId | No | Sends `task-created`. |
| `linkTaskIssue` | `tasks.ts` | `taskId`: TaskId<br>`reference`: text 1–2,048 | No |  |
| `unlinkTaskIssue` | `tasks.ts` | `taskId`: TaskId | No |  |
| `deleteTask` | `tasks.ts` | `taskId`: TaskId | No | **Deletes**, with its subtasks and clean copies of the code. |
| `reorderTasks` | `tasks.ts` | `taskIds`: list of TaskId, max 5,000, no repeats | No |  |
| `readNotes` | `tasks.ts` | `taskId`: TaskId | Yes |  |
| `readTaskNote` | `tasks.ts` | `taskId`: TaskId | Yes |  |
| `saveTaskNote` | `tasks.ts` | `taskId`: TaskId<br>`note`: text, max 200,000<br>`expected`: text, max 200,000, optional | No | `expected` is the note that the page read. If it is another one now, answers `CONFLICT`. **New argument, W3.** |
| `listTaskOutputs` | `tasks.ts` | `taskId`: TaskId | Yes |  |
| `readTaskOutput` | `tasks.ts` | `taskId`: TaskId<br>`name`: FileName | Yes | Already limited to the outputs of the task. |
| `removeTaskCopies` | `tasks.ts` | `taskId`: TaskId | No | Removes git worktrees that are clean. |

### Backlog

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `addIdeas` | `backlog.ts` | `companyId`: ClientId<br>`ideas`: list of `ideaSchema`, 1–2,000 | No | Pasting a list has no limit today. |
| `planBacklog` | `backlog.ts` | `companyId`: ClientId<br>`taskIds`: list of TaskId, 1–200 | No |  |
| `readBacklogPlan` | `backlog.ts` | `taskId`: TaskId | Yes |  |
| `saveBacklogPlan` | `backlog.ts` | `taskId`: TaskId<br>`plan`: `backlogPlanSchema` | No | Keep the domain checks: they return readable problems. |
| `setBacklogPlanApproval` | `backlog.ts` | `taskId`: TaskId<br>`approved`: true or false | No |  |

### Task guides

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `listPlaybooks` | `guides.ts` | `companyId`: ClientId | Yes |  |
| `customizePlaybook` | `guides.ts` | `companyId`: ClientId<br>`playbookId`: Ref | No | Must be a built-in guide. |
| `createPlaybook` | `guides.ts` | `companyId`: ClientId<br>`name`: text 1–100 | No | **Writes outside the data folder today.** |
| `removePlaybook` | `guides.ts` | `companyId`: ClientId<br>`playbookId`: Ref | No | **Deletes a file.** |
| `setTaskGuide` | `guides.ts` | `taskId`: TaskId<br>`playbookId`: Ref or null | No |  |
| `moveGuideStep` | `guides.ts` | `taskId`: TaskId<br>`index`: whole number, 0–29 | No |  |
| `setGuideAutoContinue` | `guides.ts` | `taskId`: TaskId<br>`enabled`: true or false | No |  |

### Client files

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `listClientFiles` | `client-files.ts` | `companyId`: ClientId | Yes |  |
| `readClientFile` | `client-files.ts` | `companyId`: ClientId<br>`path`: AbsPath | Yes | Already limited to the files of the client, 1 MB. |
| `createDocument` | `client-files.ts` | `companyId`: ClientId<br>`where`: text 1–500<br>`name`: text 1–200 | No | Name and folder are already checked. |
| `folderSwitchImpact` | `client-files.ts` | `companyId`: ClientId<br>`section`: `knowledge`, `llm-config` or `planning` | Yes |  |
| `listPastFolders` | `client-files.ts` | `companyId`: ClientId<br>`section`: `knowledge`, `llm-config` or `planning` | Yes |  |
| `isPluginFolder` | `client-files.ts` | `path`: AbsPath | Yes |  |

### Preferences

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `setClientOrder` | `preferences.ts` | `companyIds`: list of ClientId | No |  |
| `setTodayLayout` | `preferences.ts` | `layout`: `todayLayoutSchema` | No |  |
| `setGuideNewTasks` | `preferences.ts` | `enabled`: true or false | No | **Hides errors today:** `"yes"` is saved as false. |
| `setAutoSendPrompt` | `preferences.ts` | `enabled`: true or false | No | Same problem as above. |
| `setFlags` | `preferences.ts` | `flags`: list of `flagChoiceSchema`, max 100 | No |  |

### Agent accounts

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `saveAccount` | `accounts.ts` | `account`: `accountSchema`, empty `id` allowed | No | An empty `id` means “new account”, so the plain schema is too strict here. |
| `removeAccount` | `accounts.ts` | `accountId`: Ref | No |  |
| `setDefaultAccount` | `accounts.ts` | `accountId`: Ref | No | Saves an id that does not exist today: refuse it. |

## Phase 4: keys, git and repositories

### Keys

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `listSecretNames` | `secrets.ts` | `companyId`: ClientId | Yes |  |
| `listKeys` | `secrets.ts` | `companyId`: ClientId | Yes | Never returns a value. |
| `checkKey` | `secrets.ts` | `companyId`: ClientId<br>`name`: `secretNameSchema` | No | Calls the provider of the key. |
| `setKeyNote` | `secrets.ts` | `companyId`: ClientId<br>`name`: `secretNameSchema`<br>`note`: text, max 2,000 | No |  |
| `setSecret` | `secrets.ts` | `companyId`: ClientId<br>`name`: `secretNameSchema`<br>`value`: text 1–20,000 | No | **Writes outside the data folder today, and a number as value makes every key of the client unreadable.** Never log the body. |
| `deleteSecret` | `secrets.ts` | `companyId`: ClientId<br>`name`: `secretNameSchema` | No | **Deletes.** |
| `importEnvFile` | `main/index.ts` | `companyId`: ClientId<br>`text`: text, max 1,000,000 | No | The browser reads the file and sends its text. Never log the body. **New argument.** |

### Repositories

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `connectGitSource` | `repositories.ts` | `companyId`: ClientId<br>`source`: `gitSourceSchema`<br>`token`: text, max 500, optional | No | Never log the body. |
| `downloadRepos` | `repositories.ts` | `companyId`: ClientId<br>`baseDir`: UserPath<br>`repoPaths`: list of text, 1–500 | No | Slow. Sends `clone-progress`. |
| `downloadRepoByLink` | `repositories.ts` | `companyId`: ClientId<br>`link`: text 1–2,048<br>`baseDir`: UserPath | No | Slow. Sends `clone-progress`. |
| `inspectBlockedFolder` | `repositories.ts` | `companyId`: ClientId<br>`baseDir`: UserPath<br>`repoPath`: RelPath | Yes |  |
| `trashBlockedFolder` | `repositories.ts` | `companyId`: ClientId<br>`baseDir`: UserPath<br>`repoPath`: RelPath<br>`typedName`: text 1–200 | No | Moves a folder to the trash. Uses the trash port. |
| `inspectRepoLayout` | `repositories.ts` | `companyId`: ClientId<br>`projectId`: Ref | Yes |  |
| `repositoryLinks` | `repositories.ts` | `companyId`: ClientId | Yes |  |
| `scanRepos` | `repositories.ts` | `dir`: AbsPath | Yes | A missing folder gives an empty list today: answer with an error. |
| `isInsideGitRepo` | `repositories.ts` | `path`: AbsPath | Yes |  |
| `resolvePath` | `repositories.ts` | `path`: UserPath<br>`kind`: `directory` or `file` | Yes | Turns what the person typed into a full path. |

### Planning

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `setPlanningRepo` | `planning.ts` | `companyId`: ClientId<br>`path`: AbsPath | No |  |
| `createPlanningRepo` | `planning.ts` | `companyId`: ClientId<br>`path`: UserPath | No | Runs `git init`. Refused in a development copy. |
| `defaultPlanningFolder` | `planning.ts` | `companyId`: ClientId | Yes |  |
| `listPlanningFolders` | `planning.ts` | `companyId`: ClientId | Yes |  |

### Commit protection and git identity

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `guardStatus` | `guard.ts` | `companyId`: ClientId | Yes |  |
| `installGuard` | `guard.ts` | `companyId`: ClientId<br>`keepExistingHooks`: list of AbsPath, optional | No | **Writes hooks in real repositories.** |
| `gitIdentityStatus` | `git-identity.ts` | `companyId`: ClientId | Yes |  |
| `previewGitIdentity` | `git-identity.ts` | `companyId`: ClientId<br>`identity`: `gitIdentityInputSchema` | Yes |  |
| `applyGitIdentity` | `git-identity.ts` | `companyId`: ClientId<br>`identity`: `gitIdentityInputSchema` | No | **Changes `~/.gitconfig`.** Refused in a development copy. |

### Code changes

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `planningStatus` | `changes.ts` | `companyId`: ClientId | Yes |  |
| `taskChanges` | `changes.ts` | `taskId`: TaskId | Yes |  |
| `taskFileDiff` | `changes.ts` | `taskId`: TaskId<br>`projectId`: Ref<br>`file`: RelPath | Yes | Already limited to changed files. |
| `taskOutsideChanges` | `changes.ts` | `taskId`: TaskId | Yes |  |
| `taskOutsideFile` | `changes.ts` | `taskId`: TaskId<br>`path`: AbsPath | Yes | Already limited to recorded files. |

### Trackers

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `syncTrackers` | `tasks.ts` | `companyId`: ClientId | No | Slow. Calls Jira, GitHub and GitLab. |

## Phase 5: agents and terminals

### Sessions and terminals

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `startSession` | `sessions.ts` | `taskId`: TaskId | No | **Runs an agent.** |
| `resumeSession` | `sessions.ts` | `sessionId`: SessionId | No | **Runs an agent.** |
| `stopSession` | `sessions.ts` | `sessionId`: SessionId | No |  |
| `writeSession` | `sessions.ts` | `sessionId`: SessionId<br>`data`: text, max 1,000,000 | No | **Types in a terminal.** Only the WebSocket keeps the order of the keys. |
| `sendDraft` | `sessions.ts` | `sessionId`: SessionId | No |  |
| `resizeSession` | `sessions.ts` | `sessionId`: SessionId<br>`cols`: whole number, 2–1,000<br>`rows`: whole number, 1–1,000 | No | **No check today.** |
| `readSessionBuffer` | `sessions.ts` | `sessionId`: SessionId | Yes | No screen uses it. |
| `readSessionOutput` | `sessions.ts` | `sessionId`: SessionId<br>`from`: whole number, 0 or more, optional | Yes | Gives `{ text, start, end }`, and sends what follows to this connection. **New argument.** |
| `readSubagents` | `sessions.ts` | `sessionId`: SessionId | Yes |  |
| `refreshTaskSummary` | `sessions.ts` | `taskId`: TaskId | No |  |
| `giveFeedbackToAgent` | `reviews.ts` | `taskId`: TaskId | No | Starts or resumes a session. |

### Reviews

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `refreshReviews` | `reviews.ts` | `taskId`: TaskId, optional | No | Slow without a task. |

### Agent sign-in

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `checkAgent` | `accounts.ts` | `accountId`: Ref | Yes | Runs the agent command, up to 15 s. |
| `startAgentSignIn` | `accounts.ts` | `accountId`: Ref | No | Opens a terminal. Returns its SessionId. |

### One-question agent runs

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `askBacklogChat` | `backlog.ts` | `request`: `chatRequestSchema`, with `companyId` as ClientId and `key` as text 1–200 | No | Up to 2 minutes. |
| `cancelBacklogChat` | `backlog.ts` | `key`: text 1–200 | No |  |
| `suggestDescription` | `tasks.ts` | `request`: `suggestionRequestSchema`, with `companyId` as ClientId and `key` as text 1–200 | No | Up to 5 minutes. |
| `cancelDescriptionSuggestion` | `tasks.ts` | `key`: text 1–200 | No |  |
| `descriptionInstructions` | `tasks.ts` | `companyId`: ClientId<br>`subdomainId`: Ref, optional | Yes |  |

## Phase 6: what used the desktop

### Open on the computer of the server

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `detectEditor` | `workspace.ts` | None | Yes |  |
| `openClientInEditor` | `clients.ts` | `companyId`: ClientId | No | Works without Electron already. |
| `openInEditor` | `main/index.ts` | `companyId`: ClientId<br>`path`: AbsPath | No | Refused outside the client. |
| `openTaskInEditor` | `main/index.ts` | `taskId`: TaskId | No |  |
| `openClientFileInEditor` | `main/index.ts` | `companyId`: ClientId<br>`path`: AbsPath | No |  |
| `openTaskNotesInEditor` | `main/index.ts` | `taskId`: TaskId | No |  |
| `openTaskOutputInEditor` | `main/index.ts` | `taskId`: TaskId<br>`name`: FileName | No |  |
| `openAreaInEditor` | `main/index.ts` | `companyId`: ClientId<br>`areaId`: Ref | No |  |
| `openTaskChangedFile` | `main/index.ts` | `taskId`: TaskId<br>`path`: AbsPath | No |  |
| `openClientFolder` | `main/index.ts` | `companyId`: ClientId<br>`folder`: `knowledge`, `llm-config`, `planning` or `instructions` | No |  |
| `openTaskWorktree` | `main/index.ts` | `taskId`: TaskId<br>`projectId`: Ref | No | No screen uses it. |
| `openLink` | `main/index.ts` | `url`: `http(s)://` link | No | The web app should open links itself. Kept for completeness. |

### File choosers

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `pickDirectory` | `main/index.ts` | `title`: text, max 200 | No | A server has no dialog. Answers `NEEDS_INTERFACE`; use the new `listFolder`. |
| `pickFile` | `main/index.ts` | `title`: text, max 200 | No | Same as above. |

### New task window

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `openNewTaskWindow` | `new-task-drafts.ts` | `draft`: `newTaskDraftSchema` | No | The server keeps the draft and gives its id. The web app opens the tab. |
| `readNewTaskDraft` | `new-task-drafts.ts` | `draftId`: UUID | Yes |  |
| `saveNewTaskDraft` | `new-task-drafts.ts` | `draftId`: UUID<br>`draft`: `newTaskDraftSchema` | No |  |
| `finishNewTaskWindow` | `new-task-drafts.ts` | `draftId`: UUID<br>`taskId`: TaskId | No | Sends `task-created`. |

### Computer and release

| Method | Today in | Arguments | Repeat | Notes |
| --- | --- | --- | --- | --- |
| `getStayAwake` | `preferences.ts` | None | Yes |  |
| `setStayAwake` | `preferences.ts` | `mode`: `stayAwakeModeSchema` | No | Uses the stay-awake port. |
| `getReleaseStatus` | `release.ts` | None | Yes | Updates the macOS app. Answers null in the server, as it does on Linux today. |
| `startRelease` | `release.ts` | None | No | Does nothing in the server, as on Linux today. |

## New methods

These do not exist today. They bring the total to 136.

| Method | Phase | Arguments | Repeat | What it gives |
| --- | --- | --- | --- | --- |
| `listFolder` | 4A | `kind`: `directory` or `file`<br>`path`: AbsPath, optional (home folder without it) | Yes | `{ path, parent, entries: [{ name, kind }] }`. Never content. Replaces the dialog of `pickDirectory` and `pickFile`. |
| `refreshProtection` | 4A | None | No | Nothing. Replaces the refresh of the commit check when the window got focus. |
| `keyProtection` | 4B | None | Yes | `{ protection, open, canUseKeychain, reason? }`. `protection` is null before the first key. |
| `unlockKeys` | 4B | `passphrase`: text 1–1,000 | No | Nothing. Never log the body. |
| `chooseKeyProtection` | 4B | `protection`: `keychain`, `passphrase` or `key-file`<br>`passphrase`: text 1–1,000, optional. The server asks for 12 or more | No | Nothing. Never log the body. |
| `listDevices` | 7 | None | Yes | `[{ id, name, createdAt, lastUsedAt, current }]`. Never a token. |
| `createPairingCode` | 7 | `name`: text 1–60, optional | No | `{ code, link, expiresAt }`. |
| `removeDevice` | 7 | `deviceId`: UUID | No | Nothing. Closes the connections of that device at once. |
| `computerFeatures` | W3 | None | Yes | `{ platform, keychain, desktopSession, editor, agents, git, safeMode }`. What is missing has the reason. |
