# Getting started

Hatstand runs from source, so you build it on your own computer. There are no signed builds or automatic updates yet.

## What you need

- Git
- Node.js 22
- pnpm
- At least one agent, installed and signed in: [Claude Code](https://claude.ai/code) or GitHub Copilot CLI (`npm install -g @github/copilot`). Hatstand has no model of its own: it starts the agent you choose.

## Run it

```bash
git clone https://github.com/jcvargasGit/hatstand.git
cd hatstand
pnpm install
pnpm hatstand
```

It starts the server and opens Hatstand in [a window with no tabs](#the-window), or in your browser, where you choose **Pair this device** the first time. If the server is already running, it only opens the page. `pnpm server:start` starts the server without opening anything, and prints the link. The link works once, for 5 minutes, and `pnpm server:pair` gives a new one. Then follow the guided setup to add your first client.

The server keeps its data in `~/.hatstand-server-dev`, so it is safe for trying things out. Use `HATSTAND_HOME` for another folder, or [write it once](#your-settings). It starts in safe mode, which does not change your repositories or your git settings: the methods that do answer why they are off. Start it with `HATSTAND_SAFE_MODE=off` when you want them.

Closing the browser stops nothing: the agents run in the server. Stopping the server with Ctrl+C stops them, and each session can be resumed from its task.

### Your settings

Write the settings of the server once, in a file called `.env.local` at the root of the repository. Git ignores it:

```bash
HATSTAND_HOME=~/hatstand-data
HATSTAND_SAFE_MODE=off
```

`pnpm hatstand`, `pnpm server:start`, `server:token`, `server:pair`, `server:devices` and `server:check` read it, so they all use the same server from any terminal. What you write in the terminal wins. If the terminal has a `HATSTAND_HOME` of its own, nothing of the file is used, so a throwaway folder never starts with your settings. `HATSTAND_ENV_FILE` names another file. The other commands do not read it.

If a command says that the server is not running, it lists the folders where it looked.

### The window

`pnpm hatstand` opens Hatstand in a window with no tabs or address bar if this computer has Chrome, Chromium, Edge or Brave. If not, it uses the default browser. That window is paired apart from your other browsers, so it asks you to pair the first time.

`HATSTAND_BROWSER=default` always uses a tab of the default browser, and a full path chooses the browser, such as `HATSTAND_BROWSER="/Applications/Brave Browser.app"`. It must be based on Chromium.

### With a copy of your real data

`pnpm dev:sync` replaces what is in `~/.hatstand-server-dev` with a copy of your clients and tasks from `~/.hatstand`, which it only reads. Stop the server first. The copy leaves out sessions, worktrees and the keys of the server. It still points to your real repositories, so an agent started there works on your real code.

### In the window of Electron

`pnpm dev` opens the same app in a window, with the shortcuts that a browser keeps for itself and notifications that need no permission. It needs the server running, and pairs like a browser. For a server on another computer, set `HATSTAND_SERVER_URL` to its `https://` address.

### From another computer

The server listens only to its own computer. To use it from another one, put it behind HTTPS, such as with Tailscale, and follow [the steps for other devices](../apps/server/TESTING.md#phase-7-other-devices). Never open it to the public internet: whoever enters can run commands on that computer.

### Your data from the Electron app of before

If you used Hatstand when it was only an Electron app, your data is in `~/.hatstand`. The server can use it there, after a checked backup. The old app and the server cannot use the folder at the same time: both write to the same files, and the server marks every session as stopped when it starts.

To look first, use [a copy](#with-a-copy-of-your-real-data), which needs nothing closed. Then move:

1. Stop the agents, and quit the old app. The backup is refused if a file changes while it is made, and an agent that works changes the file of its session.
2. Make the backup and open Hatstand. It stops if the backup is not right:

   ```bash
   pnpm server:backup --from ~/.hatstand && HATSTAND_HOME=~/.hatstand HATSTAND_REAL_DATA=1 pnpm hatstand
   ```

   Keep the name of the folder that it prints.
3. Pair the browser, and look at your clients, tasks and notes. If something is missing, stop the server and open the old app again: nothing has changed for it until the next step.
4. Move the keys, in another terminal. After this, the old app cannot read them:

   ```bash
   pnpm desktop:export-keys
   ```

   The system can ask for permission to read its keychain. It says how many keys of each client moved, and never a value. The old file stays as `secrets.enc.electron-backup`. If the keychain does not give the keys, rename the `secrets.enc` of each client, and write the keys again in its settings.
5. Open a task, and resume its session or start an agent.

From then on, do not open the old app. Write the folder in [`.env.local`](#your-settings), so `pnpm hatstand` and the other commands use it:

```bash
HATSTAND_HOME=~/.hatstand
HATSTAND_REAL_DATA=1
```

To go back, stop the server and put the backup in its place. What you did after the backup stays in `~/.hatstand-new`:

```bash
mv ~/.hatstand ~/.hatstand-new
mv <folder of the backup> ~/.hatstand
```

The backup copies the worktrees too. Each one can have its own `node_modules`, so remove the copies of the code of closed tasks first if the folder is large.

## macOS

To have the window in Applications:

```bash
pnpm install:app
```

It is only the window, so start the server too. The app is not signed with a developer certificate, so macOS may ask you to confirm it the first time. If the app is open, the new version waits until you close it and run `pnpm install:app --apply`. `pnpm release` does the same from what is in `main`, from any worktree of the repository.

The server asks for access to the keychain when you save your first key. You can choose a passphrase or a key file instead in **Settings**.

## Linux

Support for Linux is experimental. See [Tested on Linux](#tested-on-linux) for what has been tested.

### Install the packages it needs

`node-pty`, which runs the terminals, compiles when you install. To keep the keys in the secret store of the computer, the server uses `secret-tool`. On Ubuntu and Debian:

```bash
sudo apt install git python3 make g++ gnome-keyring libsecret-tools
```

With no secret store, such as on a computer with no screen, choose a passphrase or a key file for the keys.

### Run it

Run the server as above, and use it in a browser. `pnpm server:check` says what this computer has, such as a secret store, and what to install for the rest.

### Common problems

**The sandbox stops the window from starting.** Only `pnpm dev` needs Electron, and a browser does not. Ubuntu 24.04 and later restrict what Electron's sandbox needs, and the error mentions `chrome-sandbox` or the SUID sandbox. Give Electron permission with an AppArmor profile, running these lines inside your clone:

```bash
ELECTRON=$(node -p "require('electron')" | tail -1)
sudo tee /etc/apparmor.d/hatstand-electron >/dev/null <<EOF
abi <abi/4.0>,
include <tunables/global>
profile hatstand-electron "$ELECTRON" flags=(unconfined) {
  userns,
}
EOF
sudo apparmor_parser -r /etc/apparmor.d/hatstand-electron
```

Avoid `--no-sandbox`, because Hatstand displays content from outside your computer, such as pull request comments.

**`pnpm install` fails while building `node-pty`.** Install `python3`, `make` and `g++`, then run it again.

### Tested on Linux

The Electron app of before was tested in a container with Ubuntu 24.04 on arm64. The server and the browser are new, and CI is what runs them on Linux. It does not test the window.

Not tested yet: a real Linux desktop, other distributions, GNOME Keyring or KWallet outside the tests, and the AppArmor steps above. If you try any of these, please [tell us how it went](https://github.com/jcvargasGit/hatstand/issues/new/choose).

## Without internet

Without internet, or on a machine that cannot download Electron, `pnpm install` warns and finishes. Everything works there except the window. To open the window, download the Electron zip of the version in `apps/desktop/node_modules/electron/package.json` for that machine, check it against `apps/desktop/node_modules/electron/checksums.json`, unzip it outside the repository, and set `ELECTRON_OVERRIDE_DIST_PATH` to that folder. On Linux as root, `pnpm dev` adds `--no-sandbox`, which Electron requires there.

To install only the server, with no Electron at all: `pnpm install --filter @hatstand/server...`.

### Try it without an agent

```bash
pnpm server:sandbox
```

It starts Hatstand with a made-up client, and with an agent, GitHub, GitLab and Jira that are not real. It needs no account and no internet. See [the sandbox](../apps/server/SANDBOX.md).

## Tests of the whole app

- `pnpm test:browser` drives the app in the Chrome or Chromium of the computer, with no window, throwaway data and a fake agent. To run only some suites, name them: `pnpm test:browser smoke clients`. `HATSTAND_TEST_BROWSER` says where the browser is, if it is not found.
- `pnpm test:e2e` tests the window of Electron, which stays hidden. On Linux without a screen it runs on a virtual one, so install `xvfb`. If Electron could not be downloaded, it says where to put it.

## Where to go next

- [User guide](user-guide.md): clients, tasks, guides and the board
- [How Hatstand protects your data](security.md): do this before you add a real client
