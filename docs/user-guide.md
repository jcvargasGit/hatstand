# User guide

What each part of Hatstand does. To install it, see [Getting started](getting-started.md). For what protects your data, and the limits of that protection, see [How Hatstand protects your data](security.md).

## Find your way around

### Finding your way around

Press **⌘K** (Ctrl+Shift+K elsewhere) to search tasks, notes, clients, repositories and client documents across every active client, and to run actions. **⌘N** starts a task in the window of the desktop, because a browser keeps that shortcut for itself, **⌘J** jumps to the next task waiting for you, and **⌘,** opens settings.

In the terminal, **Shift+Enter** adds a new line, **⌘←** and **⌘→** move to the start and end of the line, **⌘⌫** deletes to the start of the line, and web links open with a click.

While you scroll the sidebar, the client stays at the top in its color, with the guide or **Epics** of the tasks you see under it, until the next client takes its place.

Drag clients in the sidebar to put them in the order you want, or press Alt with the up and down arrows on a client's name.

Drag the right edge of the sidebar to make it wider or narrower. With the keyboard, move to the edge with Tab and use the left and right arrows. Double-click the edge for the usual width. Hatstand remembers the width.

**Documents** in each client shows its planning repository, knowledge, skills and guides, with a preview, and opens them in your editor to change them. Files in the planning repository reach git only when they are committed. Knowledge and skills stay outside git.

A task's details list the uncommitted changes in its repositories, so you can read a diff without leaving Hatstand.

On Linux, the shortcuts shown with ⌘ use Ctrl+Shift. The terminal shortcuts with ⌘← and ⌘→ are for macOS, and on Linux your shell has Ctrl+A, Ctrl+E and Ctrl+U.

### Where your data lives

Everything about your clients stays in one folder of the computer that runs the server, outside any repository. It is `~/.hatstand-server-dev` unless you choose another, and `~/.hatstand` if you came from the Electron app. Hatstand refuses to start if that folder is inside a git repository. Set `HATSTAND_HOME` to use another location.

```
<data folder>/
  accounts.yaml
  companies/<client>/
    company.yaml
    secrets.v2.enc   your keys, encrypted
    keys.yaml        what Hatstand knows about each key, never its value
    photo            saved copy of the client's photo
    instructions.md  starter file, for clients started from scratch
    knowledge/       created for every client
    plugin/skills/   created for every client, one folder per skill
    playbooks/       this client's task guides, when you add or customize one
    tasks/
  guard/             hashes only, no client text
  sessions/
  run/
  server/            paired devices, and the settings of the server
```

Existing knowledge and skills folders can stay where they are. Hatstand passes them to the agent by path and copies nothing into your repositories.

### Stay awake

In **Settings**, choose whether Hatstand keeps the computer awake and the screen unlocked while a session is running, or while the server runs. It is off by default. Closing the lid, locking the screen yourself, or a company security policy can still put the computer to sleep.

## Clients

### Areas and links

Every client has one page with its links: Slack, Jira, GitHub, Confluence, production, staging and anything else you open often.

A client's work is split into areas, such as search or a mobile app. Every task belongs to an area. Each client has a **Core** area for tasks that belong to no other, and it cannot be deleted. Deleting another area moves its tasks to Core.

Each area has the same view as **Documents** for its private notes, instructions and tips, along with its links, tasks and repositories. Its files live in `<data folder>/companies/<client>/areas/<area>`, a folder named after the area, such as `areas/search`. Agents read its files in its tasks. A client with no repositories works in the private folder of the task's area, so this also suits clients with no code. None of this reaches a repository.

Renaming an area in its **Settings** renames its folder too, with every file in it, so the name and the folder always match. This also applies to the default area.

- The folder keeps its name when only capital letters or punctuation change, such as `Search` to `search!`.
- When another folder already has the new name, the folder gets a number, such as `areas/search-2`. No folder is merged with another.
- An area cannot take the name of another area of the same client.
- Stop the sessions of the area first. Hatstand refuses the rename while one of them runs, because its agent works with the old folder.
- Hatstand updates what it saved with the old folder: the folder of each session and the files listed under **Changes** outside git. A session that ran inside the folder, which happens in a client with no repositories, starts a new conversation the next time; the notes of its task keep the context.
- Hatstand does not edit text. A note or document where you or an agent wrote the old path still has the old path.

When Hatstand starts, it moves folders made by older versions: areas named by an id get their readable name, and files of the removed client projects (`projects/`) that are not the starter text go to `areas/core/from-old-project-<id>`. It copies what it changes to `<data folder>/backups/folders-<date>` first, and does nothing once everything is in place.

### Monorepos and areas

An area can own whole repositories, folders inside a repository, or both. Under **Areas**, Hatstand reads each repository and offers to split it when it finds a pnpm, npm or Yarn workspace, Lerna, Nx, Turborepo, a Go or Cargo workspace, or usual folders such as `apps/` and `services/`. Nothing changes until you accept. Any repository can also be split by hand with **Several, by folder**.

The session opens at the top of the repository, and the agent is told to focus on the folders of the task's area. The repository keeps a single commit check.

### Downloading repositories

The Repositories step of a client lists the repositories of its GitHub or GitLab organization and downloads the ones you choose. The token is the client's `GITHUB_TOKEN` or `GITLAB_TOKEN` under **Keys**. When it is already saved, Hatstand uses it and lists the repositories without asking again, and **Replace token** saves a new one.

**Or download one repository from its link** takes the address of a single repository, such as `https://github.com/company/repository`, and downloads it to the folder you choose, the client folder by default. The link must be on the client's GitHub or GitLab. A public repository needs no token.

A repository that is already in the folder is added to the client as it is, also when you cloned it over SSH or with a host alias. When the folder holds a different repository, or files that are not a repository, the download stops and offers **Replace folder**. It shows what is only on this computer, such as changes that are not committed, and asks you to type the name of the repository. Hatstand then moves the folder to the trash of this computer, where you can get it back, and downloads the repository in its place. It never deletes a folder.

The repositories of the client are listed by area, with a filter by name. A repository that changes area moves to its new group.

### Planning repository

If a client keeps specs, tickets, RFCs and decisions in its own repository, choose it under **Planning**. You say which folder holds each kind of thing, and the map is saved with the client, outside git. Every session can reach that repository and is told to save lasting work there. Task notes stay your private draft.

Agents are told not to commit or push there unless you ask. This is an instruction, not a block. The repository has no commit protection, because what it holds may need to be committed. Choose it from **Planning**, or with **Use for planning** in the list of repositories. Either way it moves out of Repositories, and **Move back to Repositories** undoes that. The folder must be a git repository or a folder inside one.

If the client has no such repository, plans stay in a private default folder with no git. To keep them in git, **Create repository** makes one, by default next to the client's code. It has a `README.md`, `specs/`, `decisions/` and `templates/`, and one commit made with the git email of that folder. If that folder has no email, Hatstand stops and tells you. The repository has no remote, so it stays on this computer, with no backup, until you add one and push.

### Keys and secrets

The **Keys and secrets** step of a client lists its keys by service. Each key says what Hatstand uses it for:

| Key | Used for |
| --- | --- |
| `GITHUB_TOKEN` | Brings in the issues assigned to you, lists and downloads repositories, signs git in during sessions, and reads pull requests for review. `GH_TOKEN` is used when this one is missing. |
| `GITLAB_TOKEN` | The same, on GitLab. `GITLAB_URL` is the address of your GitLab, and Hatstand saves it when you connect GitLab. |
| `JIRA_SITE`, `JIRA_EMAIL`, `JIRA_API_TOKEN` | Bring in the Jira issues assigned to you. Jira needs the three. |
| Any other key | Agents read it as an environment variable in this client's sessions. You can write a note saying what it is for. |

A value is never shown again once it is saved. To change a key, such as a token that expired, choose **Replace** on its row and paste the new value. The name stays, and nothing has to be deleted first. Each token has a link to the page where you create a new one, and says which permissions it needs. Sessions already running keep the old value until they restart.

**Check** asks the provider whether a token still works. Hatstand also checks a token when you save or replace it. A key then shows one of these:

- **Valid**, with the date it expires when the provider reports one. GitHub and GitLab do. Jira does not, so a Jira token never shows a date.
- **Expires in** a number of days, from 14 days before.
- **Expired**, after that date.
- **Rejected**, when the provider refused it. Hatstand also marks a key as rejected when it is refused while importing assigned work, listing repositories or reading pull requests.

While a key is rejected, expired or about to expire, the Review step and the setup card of the client ask you to replace it.

### Who commits

The Commit identity step of a client sets the name, email and GitHub user for a folder, with the same `includeIf` rule of git you could write by hand. It shows what it will write and waits for you. It adds one rule to your global git config, keeps a private copy of that file first, and writes its values in `~/.gitconfig.d/hatstand-<client>`. If the folder already has a rule of yours, it leaves your files alone and only checks them. Task copies follow the same rule, because git looks at where the repository really is. Agents of that client also get the identity directly, and are told not to change it. SSH keys and AWS profiles stay as you have them.

### Editing a client's files

Hatstand shows knowledge, skills, guides and area files, and you change them in your editor. **Edit in VS Code** opens a file, and what you change shows in Hatstand when you come back. Commit protection learns the new text when you come back to Hatstand and when a session starts. A commit made before either of those is checked against the previous version.

### Accounts for one client

An account can serve every client or only one. Add one in the client's **Agent** step, or under **Settings**. It then appears only for that client, and removing the client also removes the account from Hatstand. Its sign-in folder is not touched.

### The model of a client or a task

Choose **Default model** in the client's **Agent** step, and **Model** in New task or Task settings. Hatstand uses the model of the task, else the one of the client, else the one of the agent account. With none of them it passes no model, so the agent uses its own default: in Claude Code, the one you last saved with `/model`.

**Another model…** takes any name the agent knows. A model belongs to the agent it was chosen for, so a task that uses Copilot ignores the Claude model of its client. A change applies the next time a session starts or is resumed. The backlog chat and **Improve description** use the model of the client.

### GitHub Copilot

Accounts can use Claude Code or GitHub Copilot CLI, chosen per client or per task. Install Copilot with `npm install -g @github/copilot`, and leave the sign-in folder empty to use the login you already have.

Copilot would otherwise use a client's `GITHUB_TOKEN` or `GH_TOKEN` as its own login, so Hatstand keeps those two out of Copilot sessions. Git still authenticates with the client's token through Hatstand's credential helper, but `gh` inside the session uses its own login. To give a Copilot session a token of its own, save it as `COPILOT_GITHUB_TOKEN`.

The subagent panel and the notice for a session waiting at its prompt work with Claude Code only. Permission questions are reported for both.

### Archive or remove a client

In **Settings**, archive a client to hide it and its tasks while keeping everything. An archived client can be restored, or removed in one of two ways:

- **Keep the files:** the client's Hatstand folder moves to `<data folder>/removed/`. Its hashes stay, so commits in your other protected repositories keep blocking that knowledge.
- **Delete the files:** the client's Hatstand folder is deleted.

Both delete the client's saved keys and remove Hatstand's commit check from its repositories, restoring any hook that was there before. A repository another client also uses keeps its check. Hatstand never deletes repositories, folders you added from elsewhere, or Claude Code's conversations.

## Tasks

### The view of a task

Clicking a task opens one of three views, and a task with a running session opens on its terminal.

- **Overview** (⌘1): what you need at a glance. It shows where the task is and which guide step it is on, the last thing the agent did, the checklist, the session, the documents the agent saved for you, the repositories it changed with their files, and the pull requests. Each copy of the code has a button that opens it in your editor, named after it, such as **Open in Cursor**.
- **Task settings** (⌘2): what the task is set up with, in the same form as a new task: description, type, guide and its current step, area, agent, model, priority, repositories and code mode. Each change is saved at once. Each repository has a button that opens it in your editor. A task with its own copy of a repository offers two: the copy, and the original repository. Nothing appears in both Overview and Task settings.
- **Terminal** (⌘3): the agent, using all the space. ⌘B hides the sidebar too, and **Full screen** (⌘Enter) gives the whole window to the terminal. Beside it, **agent work** shows the agent's summary, the repositories of the task, the files the agent changed in each repository, the files it created, and your own note. Each repository has two icons: one opens it in your editor, and one opens its page on GitHub or GitLab when it has one. The files created include the notes of the task, the documents the agent wrote for you, and files it wrote outside the repositories, such as in the knowledge folder. Click the title of a section to fold it away; Hatstand remembers which ones you folded, for every task. A long section scrolls inside itself, so it never pushes the others out of view. A file or a web page named in the summary is a link: a file opens in your editor and a page in your browser. The note is written in Markdown, with a toolbar for the formatting and a **Markdown** button that shows the source. See [Writing in Markdown](#writing-in-markdown). Each file is a link that opens it in your editor. The list updates by itself while the session runs. **Hide agent work** gives its space back to the terminal.

**Documents** can open everything of a client in your editor: repositories, planning, knowledge, skills and guides in one window. It uses the first one installed of VS Code, Cursor, Windsurf, Zed, Sublime Text and IntelliJ IDEA. The workspace file lives in `~/.hatstand`, out of every repository.

**New task** at the top of the list and the board opens the form in the side panel, with the client you are looking at already chosen. The title and the description are on the left, and the other settings on the right: client, guide, area, agent, model, priority, repositories and code mode. The buttons that create the task stay at the bottom. In a narrow panel the two sides stack. **Improve description** asks the assistant for a fuller description. You can close its dialog while it writes: it continues in the background, the button shows that it is writing, and clicking it again shows the progress or the text to accept. Only **Cancel** stops it.

**Open in new window** moves the form to a tab or a window of its own, with everything you wrote and chose, so you can keep using Hatstand while you write. Creating the task there shows it, selected, where you opened the form.

**Create and start session** opens the agent and sends its first prompt, so it starts working at once. Claude Code does not ask about the folders Hatstand created for the client, such as its knowledge, areas and tasks. It can still ask whether you trust a repository the first time it works there, and about each repository of the task outside the session folder. The prompt is sent after you answer. Hatstand never presses Enter while the agent asks you something else, and a step that needs your approval always waits for you. To have the first prompt wait for Enter, turn off **Send the first prompt of a task without waiting for Enter** in **Settings**.

The sidebar lists the tasks of each client under the guide they follow. The task you used last goes first, and so does its guide. You use a task when you start or resume its session, write to the agent or answer it. What the agent does on its own does not move a task. Under the title of each task are its number and its type, and the step it is on when the sidebar is wide enough. Point at that line to read it in full. Tasks with no guide are under **Not classified**. The **+** beside the name of a guide opens New task with that guide chosen, and the one beside **Not classified** opens it with no guide.

**Epics**, in each client of the sidebar, lists the tasks that have subtasks. The arrow of an epic shows all its subtasks, open and closed, and its name opens the epic. The **+** beside a task adds a subtask: the task becomes an epic and moves from **Tasks** to **Epics**. Its open subtasks are also in **Tasks**, where each one names its epic. Closed epics are under **Closed epics**. Click **Epics** to fold the list away; Hatstand remembers your choice.

**Needs you** in the sidebar lists what is waiting for you in the same tree: client, in the order of your clients, then guide, then tasks. Click its title to hide or show the list; Hatstand remembers your choice and keeps the total in view.

Right-click a task in the sidebar to flag it with an emoji, such as 🚩 for what matters most. Pick one from the list or type another, and choose **Remove flag** to clear it. An emoji you type is added to the list. **Settings → Task flags** changes the emoji and the name of each flag, adds and removes flags, and puts back the first ones. The name shows when you point at a flag. The flag shows before the task's name, with the state of the task on its corner, and does not change the order of the list. The sidebar lists every open task of a client; finished ones stay under **Done and archived**.

### Writing in Markdown

Descriptions, notes and documents are written in Markdown. Hatstand shows headings, lists, checklists, links, quotes, crossed-out text, footnotes, tables, code with the colors of its language, and diagrams.

- **Tables and diagrams** in a text field are shown drawn. Click one, or move into it with the arrow keys, to see and change its Markdown. Leave it and it is drawn again.
- **Diagrams** are code blocks with the language `mermaid`. See what you can draw in the [Mermaid documentation](https://mermaid.js.org/intro/). When a diagram has an error, you see the reason and its text.
- **The toolbar** writes a table, a diagram or a code block for you to change.
- **Copy code**, on a code block, copies it without opening the field.

HTML and images are not shown: you see the HTML as text, and the description of the image. Checklists in a preview are only to read.

### Task numbers and issues

Each client numbers its tasks #1, #2 and so on. A deleted task keeps its number, and the next task gets a new one.

Hatstand shows the number with the id of its client, such as `acme#12`. This reference names one task across every client, in the backlog or in progress. Copy it, or the UUID of the task, from the header of a task or from the details of a backlog item. Paste either one in the search (⌘K) to find the task from any client.

Under **Task settings**, a task can be linked by hand to a GitHub, GitLab or Jira issue, by pasting its link or a key such as `owner/repo#12`. The task keeps its number, and both show in its header. An issue can be linked to one task only. Hatstand does not create or change issues.

### Stages

The guide decides how a task moves. **Implement a task** counts as code work, and so does a task with no guide in a client with repositories.

Code work goes through **Described**, **Planning**, **Implementing**, **Committed**, **PR open**, **Copilot review**, **Team review**, **Waiting for merge** and **Merged**. Hatstand moves it from what it can see: the session, the guide step, the commits and the pull request. Without a repository it stops at **Implementing**, and without Copilot on the pull request that stage is left out. Other guides follow their own steps.

A pull request counts as ready when its checks pass and no review thread is open, and it has an approval if the repository requires one. Open threads move the task to **Needs you**. Hatstand never merges for you, and you close the task yourself after the merge.

### Task guides

A guide lists the steps of a kind of work. Hatstand includes **Implement a task**, **Review a pull request**, **Investigate a bug**, **Investigate a topic**, **Create tasks from requirements**, **Write an RFC**, **Debug with AWS logs** and **Check dashboards**. Choose one when you create a task, or later in its settings. The guides you use most come first in the list: Hatstand counts each task you create with a guide.

**Investigate a topic** is for an open investigation, such as a spike or an idea to look into. The agent reads the documents you give it, investigates, and ends with one Markdown file with the result, saved in the folder of the task's area, or in the client's knowledge when the task has no area. It creates no tasks. You can use the document later, for example with **Create tasks from requirements**. In a client with repositories, a new task starts with **Implement a task**. You can turn that off in **Settings**.

Each step writes its prompt in the terminal without sending it, except the first prompt of a task, which is sent for you unless you turned that off. You read it and change it if you want. While there is text in the terminal, the button says **Send to agent**: it presses Enter for you, and Hatstand presses Enter only when you choose it. Hatstand never writes over your text, so send it or clear it before you change step.

**Next step** turns on when the agent says the step is finished, with no question left that blocks moving on. A step the agent finished shows ✓ in the guide bar, also a later step it did along the way. Hatstand keeps the finished steps with the task, so they are still there after you stop the session or restart Hatstand. You still decide when to move on, unless you check **Continue by itself** beside **Next step**. Then Hatstand sends each next step as soon as the agent finishes one and waits at its prompt, and tells the agent to stop only for a question or a blocker. It is set per task and is off at first. It never sends a step that needs your approval or a step you do yourself, and it waits while the agent asks you something or you have text in the terminal. If the agent does not say so, you can still jump to any step, and write anything else to the agent. Hatstand knows you have text from the keys you press, not by reading the screen, so after an unusual way of clearing the box, **Send to agent** may send an empty Enter.

To change a guide for one client, open **Task guides** in its settings and choose **Customize**, or create a new one. Hatstand opens the copy so you can edit it. A guide is a YAML file:

```yaml
name: Review a pull request
type: pr-review
steps:
  - name: Read the PR
    prompt: 'Use /review-pr on {link} for "{task}". Do not post anything.'
  - name: Check the ticket
    you: Confirm the ticket {ticket} is the right one.
  - name: Post comments
    approval: true
    prompt: Post only the comments I approved.
```

The optional `type` tells Hatstand how to treat the task: `implementation`, `pr-review`, `investigation`, `design`, `planning`, `testing`, `release` or `report`. Only `implementation` waits for a merge to finish. In a client with repositories, a guide of your own without a `type` counts as `implementation`.

A task keeps its own copy of the steps, so editing a guide does not change tasks already underway. **A step marked `approval` is a label and an instruction to the agent, not a technical block.** An agent with broad permissions could still act early, so keep permission prompts on when that matters.

Hatstand does not manage a browser. For a browser step, connect your own tool to the session and sign in with the right client's account. The agent can see whatever that browser can open, so keep clients in separate browser profiles.

### Reading a repository, and changing it

The repositories you select in a task tell the agent where the work lives. It reads the original folders and does not change them.

When the agent needs to change a repository, it runs `hatstand-edit-repo "<name>"`. Hatstand then creates a git worktree in `<data folder>/worktrees/<client>/<task>`, on a new branch named `hatstand/<task>`. It starts from the remote's main branch, and it has no upstream, so a plain `git push` cannot reach main by accident. Two tasks in the same repository cannot change each other's files, and your own checkout stays as you left it.

A planning repository, or a repository that is a knowledge or skills folder, is for control and not for work: it is not offered for tasks, it gets no copy, it never appears as a changed repository, and it has no commit protection, because what is in it may need to be committed. Choosing a registered repository as the planning repository moves it there.

Only repositories with a copy appear as changed. In review, the task lists them with what changed, and **Open in VS Code** opens all the task's copies in one window.

- The agent is told not to edit originals, and that instruction is not a technical block. If a repository has commit protection, a commit in the original during the session is refused. Editing a file there is not prevented.
- A copy starts without installed dependencies or ignored files such as `.env`. The agent is told to install what it needs.
- Commit protection also applies inside copies.
- **Remove copy**, in the task details, deletes the folder and keeps the branch. Hatstand refuses if a file is not committed.
- Choose **Shared folder** in the task details to work in the client's folder, as tasks created before this did. Changes then lists what changed since the agent first worked on the task, and hides older files until you ask for them.

**Changes** also lists what the agent wrote outside those repositories, in a group called **Outside git**: planning, knowledge and area files, the notes and documents of the task, and a repository the agent created. Each file shows its full path and whether it was added, modified or deleted.

- Click a file to see it: a new text file shows its content. A modified file shows no diff, because no earlier copy is kept outside git. The button next to it opens the file in your editor.
- A file the agent writes with its own tools appears at once. A file written with a shell command appears when the agent ends its turn.
- Hatstand follows the folders the session can write to. It skips heavy folders such as `node_modules` and build output, and stops at 5,000 files, so in a very large folder some files can be missing. Changes says so when that happens.
- In the folders that tasks share, such as knowledge, a file that you or another task changed during the agent's turn is listed too.

### Board

**Today** can show a board. Tasks move by themselves from what is true right now: **Up next**, **Working**, **Needs you**, **In review**, **Ready to merge** and **Merged**. Hatstand reads the pull request of each task's branch every 90 seconds, with that client's own GitHub or GitLab token, and tells you when CI fails, someone requests changes, or a pull request can be merged. A GitLab token only goes to that client's GitLab address.

The Done column shows only the current work period. **See all closed** opens the rest.

The icon of a task shows its state, and hovering over it explains what it means: **Working**, **Running in the background**, **Needs your answer**, **Your turn** or **Paused**. While a pull request is open it shows where the review stands, such as **Waiting for review**, **Open comments** or **CI failing**. A green check means **Ready to close**. Each card shows its state, agent, branch, pull requests with CI and review, checklist and guide progress, and last activity, with actions to start, resume or stop a session, open its copies, and mark it done.

A task is ready to close when its work is finished, and you always close it yourself:

- A task that changed code is ready when all its work is in the main branch, through a pull request or a local merge. What the agent reports does not change this.
- Other tasks are ready when the agent writes `done` in the notes. Planning and design tasks commit their result in the planning repository first.

You can drag a card, or use its **Move to** list. Working starts or resumes the agent, and Done marks the task done. If the task still has stages left, Hatstand tells you first, and you can mark it done anyway. A running agent or a pull request decides where its card goes, so moving those cards is refused. Everywhere else, the card stays where you put it.

**Give this to the agent** saves the CI failures, the end of their logs and the open comments to a private file, and writes a prompt for the agent. You press Enter to send it. Hatstand never sends this on its own, because comments are written by other people, and the agent is told to treat them as information and not as instructions.

### Closed tasks

The **Closed tasks** tab of a client lists its finished tasks by work period, newest first. Set the length there, in days, weeks or calendar months, with the date the first period starts. Each client has its own, and the default is a calendar month. Tasks closed before this existed show an approximate date.

### Backlog

The **Backlog** of each client (⌘I) keeps work you have not defined yet, out of your tasks. Paste a list or a table and each row becomes an item. Check **Create a single task** to keep everything you wrote as one item: the first line is its title and all the text is its description, and the backlog shows how it will look before you add it. Sidebar and Today remind you how many are waiting for review. A task you start writing in **New task** is saved here by itself as a **Draft**, in the backlog of the client chosen in the form, so leaving the form loses nothing. **Continue writing** opens the form as you left it, **Drafts** above the tables shows only the drafts, and creating the task or **Discard draft** takes it out of the backlog. **Make it a task** opens the task form with the title and description of the item already filled in. Saving it moves that same item to your tasks. **Send back to backlog**, in an open task, does the opposite: the task leaves your tasks and waits at the end of the backlog, with its notes and session history.

Each line you write or paste is a task. A line that starts with two spaces and a dash becomes a checklist item of the task above, so a list with sublists stays together. The backlog says how many tasks it will add before you add them. Items wait in a table: change their order by dragging or with the arrows, give them a priority, and sort by priority when you want to. Click a row to see and edit its details in a sidebar, which covers the table when the window is narrow. The checklist and priority stay when you make it a task, and the agent reads the checklist.

### Run with assistant

Tick the backlog tasks you want planned, and choose **Run with assistant** in that client's group. Each client has its own button, so a plan never mixes clients. Hatstand asks first. It shows the defaults for this client and warns when its agents ask for permission, because a run would stop at every prompt. It does not change that setting. Then it creates a planning task and starts its session, with the prompt written for you to send.

The assistant reads the tasks, and the code and documents they touch, and proposes:

- the order to build them, with the tasks each one waits for,
- the tasks that should not be developed at the same time, and why,
- the tasks left out because they need your decision first, with the question to answer.

It writes the plan as JSON in `<data folder>/companies/<client>/tasks/plans/<task>.json`, outside any repository, and names each task by its number, such as 12 for #12. A Zod schema checks it, and the assistant runs `hatstand-check-plan` to check it the same way before it finishes. The planning task shows the plan, and you can edit it there. Each change is checked as you make it.

**Approve plan** records that you reviewed this exact version. It does not start or change any task, and the backlog stays as it was. If the plan changes after you approve it, the approval no longer counts, and you approve it again.

The client's settings keep the defaults for a run: 2 tasks at a time, and stop at the commit. For now the assistant only proposes the plan.

The assistant gets no copy of any repository in this task, and commit protection refuses commits in the originals. Reading the code is allowed. Not editing files is an instruction, not a block.
