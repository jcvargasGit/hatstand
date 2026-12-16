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

It starts the server and opens Hatstand in your browser, where you choose **Pair this device** the first time. If the server is already running, it only opens the page. `pnpm server:start` starts the server without opening anything, and prints the link. The link works once, for 5 minutes, and `pnpm server:pair` gives a new one. Then follow the guided setup to add your first client.

The server keeps its data in `~/.hatstand-server-dev`, so it is safe for trying things out. Use `HATSTAND_HOME` for another folder. It starts in safe mode, which does not change your repositories or your git settings: the methods that do answer why they are off. Start it with `HATSTAND_SAFE_MODE=off` when you want them.

Closing the browser stops nothing: the agents run in the server. Stopping the server with Ctrl+C stops them, and each session can be resumed from its task.

### With a copy of your real data

`pnpm dev:sync` replaces what is in `~/.hatstand-server-dev` with a copy of your clients and tasks from `~/.hatstand`, which it only reads. Stop the server first. The copy leaves out sessions, worktrees and the keys of the server. It still points to your real repositories, so an agent started there works on your real code.

### In a window of its own

`pnpm dev` opens the same app in a window, with the shortcuts that a browser keeps for itself and notifications that need no permission. It needs the server running, and pairs like a browser. For a server on another computer, set `HATSTAND_SERVER_URL` to its `https://` address.

### From another computer

The server listens only to its own computer. To use it from another one, put it behind HTTPS, such as with Tailscale, and follow [the steps for other devices](../apps/server/TESTING.md#phase-7-other-devices). Never open it to the public internet: whoever enters can run commands on that computer.

### Your data from the Electron app of before

If you used Hatstand when it was only an Electron app, your data is in `~/.hatstand`. The server can use it there, after a checked copy, and the keys need one more step. Follow [Your real data](../apps/server/TESTING.md#phase-8-your-real-data).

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

The Electron app of before was tested in a container with Ubuntu 24.04 on arm64. The server and the browser are new, and CI is what runs them on Linux.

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
