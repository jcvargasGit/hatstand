# Hatstand

**One workspace for all your clients, without mixing their context.**

Hatstand is a workspace for contractors and freelancers who work for several clients at once. Each client gets its own repositories, knowledge, skills, keys, agent account and tasks. An agent working for one client sees only that client, and commit checks help keep client data out of your repositories.

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![CI](https://github.com/jcvargasGit/hatstand/actions/workflows/ci.yml/badge.svg)](https://github.com/jcvargasGit/hatstand/actions/workflows/ci.yml)

![The Today view of Hatstand, with made-up clients](docs/images/today.png)

> **Early version.** Hatstand runs from source, for developers. It works on macOS, and support for Linux is experimental. There are no signed builds or automatic updates yet.

## What it does

- **Today** shows what is waiting for you, what is running and in which client, and what comes next.
- **Clients** each have their own areas, repositories, knowledge, skills, keys and tasks, with a guided setup that can start from scratch.
- **Sessions** run Claude Code or GitHub Copilot CLI in a built-in terminal. An agent gets the keys and knowledge of that client only.
- **Task copies** give each task its own git worktree and branch, so tasks cannot change each other's files and your checkout stays as you left it.
- **Task guides** walk through a kind of work step by step. Hatstand writes each prompt, and you send it when you are ready.
- **Run with assistant** reads the backlog tasks you pick and proposes an order to build them, what not to run at the same time, and what needs your decision first.
- **The board** moves tasks by itself from what is true right now: the session, the commits, the pull request, CI and reviews.
- **Assigned work** comes in from Jira, GitHub and GitLab with each client's keys.
- **Commit protection** blocks commits that contain the keys or knowledge of any client.
- **Agent accounts** belong to you. Choose a personal or company account per client or per task.

## What Hatstand is not

- **It is not a model, an assistant, a chatbot or an agent.** Hatstand has no model of its own, and no model API, SDK or API key. It organizes your clients and starts an agent in a terminal.
- **It does not generate code by itself.** It needs an agent CLI that you installed and signed in to. Without one, you can still organize clients, tasks and keys, but no session runs.
- **The agent is your choice.** Hatstand is agent-agnostic. Claude Code and GitHub Copilot CLI are the two adapters that exist today, and you choose which one a client or a task uses. A few features work with Claude Code only for now. To add another agent, see [Adding an agent](docs/architecture.md#adding-an-agent).

## Get started

You need Git, Node.js 22, pnpm, and [Claude Code](https://claude.ai/code) or GitHub Copilot CLI signed in.

```bash
git clone https://github.com/jcvargasGit/hatstand.git
cd hatstand
pnpm install
pnpm hatstand
```

It starts the server and opens Hatstand in a window with no tabs, or in your browser. Linux needs a few more packages. To have the window of Electron, or to use it from another computer, see [Getting started](docs/getting-started.md).

## Your data stays yours

- Everything about your clients stays in a folder of your computer, outside any repository. Hatstand refuses to start if that folder is inside a git repository.
- Keys are encrypted, and what opens them is in the secret store of your system, or is a passphrase or a file that you choose.
- Only the browsers you pair can open Hatstand. Each one has its own access, which you can remove.
- Context reaches the agent through launch flags, so no client file is added to your repositories.
- Hatstand has no cloud and no telemetry. It only talks to the services you connect, such as GitHub, GitLab and Jira, and your agents talk to their own providers.

These protections prevent accidents. **They are not a security boundary against a hostile agent**, and an agent can read the keys of its client from its environment. Read the [limits](docs/security.md#limits) before you rely on them.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | Install on macOS and Linux, and fix common problems |
| [User guide](docs/user-guide.md) | Clients, tasks, guides, the board, the backlog and shortcuts |
| [How Hatstand protects your data](docs/security.md) | What it protects, how, and its limits |
| [Architecture](docs/architecture.md) | How the code is organized, and how to add an agent |

## Contributing

Bug fixes, docs and tests are welcome. For a new feature, please open an issue first. Read [CONTRIBUTING.md](CONTRIBUTING.md) to set up, and [SECURITY.md](SECURITY.md) to report a security problem privately.

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[Apache-2.0](LICENSE). See [NOTICE](NOTICE) and the [third-party licenses](THIRD_PARTY_LICENSES.md).
