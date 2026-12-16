# How Hatstand protects your data

Hatstand is built so that one client's data does not reach another client or a repository by accident. This page explains how it does that, and where that protection ends.

To report a problem, see [SECURITY.md](../SECURITY.md).

## How client data stays out of git

1. **Location.** Client data lives outside your repositories.
2. **No files in the repository.** Context reaches the agent through launch flags. For Claude Code they are `--add-dir`, `--plugin-dir`, `--append-system-prompt-file` and `--settings`. The settings file of a session is in Hatstand's data folder, and it lists the folders Hatstand created for the client, so Claude Code does not ask whether to trust them. Your repositories are never listed there: Claude Code still asks about those.
3. **Commit check.** A pre-commit hook compares staged additions with hashes of every client's keys, knowledge, skills and instructions.
4. **No bypass by agents.** A hook of the agent, for Claude Code and for GitHub Copilot CLI, rejects `--no-verify` and `git commit -n`.

## How clients stay apart

An agent starts from a short allowlist of environment variables, then gets the keys of its client. Keys of other clients, and anything else in the environment of the server, do not reach it. Each session also gets only that client's knowledge and skills.

## How keys are stored

Keys are saved in `secrets.v2.enc`, one file for each client, encrypted with AES-256-GCM. One data key opens them all, and you choose in **Settings** what protects it:

- **The keychain of the system:** Keychain on macOS, and GNOME Keyring or KWallet on Linux.
- **A passphrase:** you write it in the browser each time the server starts. Hatstand never saves it, and cannot recover it.
- **A key file:** outside the data folder, so a copy of the data does not open the keys.

While the keys are closed, Hatstand works, and what needs a key asks for it.

Next to it, `keys.yaml` keeps what Hatstand knows about each key that is not secret: its name, when it was saved, your note, and what the provider answered the last time it was checked, with the expiry date if it gave one. It never holds a value, and it is not encrypted, so do not write a secret in a note. The interface never receives a value either, and the log of the server has only the name of each method and how it ended.

## Who can open Hatstand

**Whoever enters can run commands on the computer of the server**, because that is what an agent does. So the door is narrow:

- The server listens only to its own computer. It refuses to start with the address of another one that has no HTTPS.
- Each browser is a device that you pair with a code. The code works once, for 5 minutes. The access of a device is saved only as a hash, ends after 30 days without use, and you can remove it in **Settings**, which closes its terminals at once.
- A page of another site cannot use the server: it checks the address of each request, and the access never travels in a cookie or in an address.
- Every call is checked against the schema of its arguments, and paths must belong to the client.
- Safe mode, on unless you turn it off, refuses what changes things outside the data folder. It does not limit an agent.

The window of Electron is one more device, with no extra permission. It opens only the server, and sends web links to your browser.

## What leaves your computer

Hatstand has no telemetry. It connects to the services you set up: GitHub, GitLab and Jira, with each client's keys. A GitLab token only goes to that client's GitLab address. Checking a key sends it to its own provider and nowhere else, when you save it, replace it or choose Check. It also downloads a client's photo when you give it a link. The agents you run talk to their own providers under their own terms.

## Limits

- A program that runs as your user can read the data folder, and the access of the terminal in it. Hatstand does not protect you from your own computer.
- A browser keeps its access and the text not saved yet. If you lose a computer, remove it in **Settings**.
- The check runs where it is installed. Use **Protect repositories** in each client's Protection step, and again after your knowledge changes or you add repositories. The step lists any repository left unprotected and why.
- A repository that already has a pre-commit hook, or uses a shared hooks folder, is reported and left unchanged.
- Only exact matches count. Rewritten knowledge, or a key split across lines, is not detected.
- Knowledge is flagged at three or more matching lines of 40 characters or longer, to avoid false alarms.
- A person can still run `git commit --no-verify`, and an agent could find another way around the hook. This prevents accidents, and is not a security boundary against a hostile agent.
- Knowledge folders inside a repository can be committed there. Hatstand warns you when you add one.
- Agents can read the client's keys from their environment. Keep permission prompts on unless you trust the work.
- A step marked `approval` in a task guide is a label and an instruction to the agent, not a technical block. An agent with broad permissions could still act early.
- The agent is told not to edit the original repositories, and that instruction is not a technical block.
- Hatstand does not manage a browser. If you connect one to a session, the agent can see whatever that browser can open, so keep clients in separate browser profiles.

## Git access

Downloaded repositories keep no token on disk. A repository downloaded from a link must be on the client's GitHub or GitLab host, so the token never goes to another site. In a client's sessions, git uses that client's token for its GitHub or GitLab host. Outside Hatstand, such as in your own terminal, git uses whatever login you have there, so a private repository may ask you to sign in.
