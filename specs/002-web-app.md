# 002: The web app

This spec covers the interface, `apps/web`, and the window that opens it, `apps/desktop`. The server, its messages and its security are in [001](001-monorepo-and-server.md). Phases and order are in [003](003-first-version.md).

## What we want

One interface, written once, that works on a computer: in a browser and in Electron. It talks to the server only over the network.

### Done when

| # | Goal | How we check it |
| --- | --- | --- |
| 1 | It runs in a browser with no Electron | The [main flows](003-first-version.md#main-flows) pass as tests in Chromium |
| 2 | `apps/web` imports nothing from `apps/server` or Electron | The import test of 001 |
| 3 | Losing the server is clear, and loses nothing you wrote | A test stops the server while you write a note, starts it again, and finds the note saved |
| 4 | Reload, Back and shared links work | A test opens each kind of page by its address |
| 5 | Electron is only a window | `apps/desktop` has no screens, and does not import the server |

### Not in this spec

**Phones and tablets.** Also a new look, new features, or notifications with the app closed.

## The pattern: one web app with thin shells

1. **A shell has no screens and no logic.** If a shell needs a screen, the screen goes in `apps/web`. The only exception is the page that says the server is not running.
2. **The screens never ask “is this Electron?”.** They ask “can this device do it?”.
3. **The browser is the default.** Everything works with no shell. A shell only adds.
4. **A shell opens the address of the server**, and has no copy of the interface. So both always have the same version.

Electron stays because it works today. Changing it later touches only `apps/desktop`.

## Folders

```
apps/web/
├── index.html  vite.config.ts
└── src/
    ├── main.tsx  App.tsx
    ├── components/  hooks/    the ones of today
    └── lib/
        ├── connection/        talks to the server. Nothing else does
        ├── platform/          what this device can do
        ├── navigation/        the address of each page
        └── ...                the helpers of today

apps/desktop/src/              main, windows, preload, offline.html
```

The screens keep calling `api.createTask(…)`. Only what is behind `api` changes. Ten files use `window.hatstand` directly today: `lib/connection` installs the bridge there before the first screen is drawn, unless the Electron app of today already did.

## The connection

`packages/contract/src/connection.ts`:

```ts
type ConnectionState = 'connecting' | 'connected' | 'lost' | 'not-allowed';

type Connection = Bridge & {
  state(): ConnectionState;
  onState(listener: (state: ConnectionState) => void): () => void;
};
```

| State | What you see |
| --- | --- |
| Connecting | “Connecting to Hatstand” |
| Connected | Nothing special |
| Lost | A line at the top: “Connection lost. Trying again”. The page stays. Something that changes the data is refused, with a message |
| Not allowed | The pairing screen |

| Situation | What happens |
| --- | --- |
| Trying again | It waits longer each time, up to 10 seconds. It tries at once when you return to the page |
| It comes back | Every screen reads its data again, as after a `state-changed` |
| A call that only reads, while lost or with no answer | It waits and is sent again. Equal reads that wait become one |
| A call that changes something, while lost | It is refused at once with a message |
| A call that changes something had no answer | It is **not** sent again. The screen says that the result is unknown |
| The server has a new version | The page asks you to reload |

**Reading less.** There is never more than one full read on its way and one waiting.

### What you were writing

`lib/connection/pending-saves.ts` keeps the text that could not be saved, outside the components, so it survives leaving a screen. The newest text of each field wins. It is saved in order when the connection returns, and while something waits, closing the page asks first.

It covers the texts that save by themselves: the note of a task, the draft of a new task (in the page and in its tab), the note of a key, and the title and description of a task. These are the only changes sent again, because saving the same text twice does nothing. A draft that does not know its id is found by the key of its form, so it is never two.

- A title or a description that waits shows on every screen, also after you leave and come back.
- A field shows what is saved until you write in it. Leaving a field saves only what you wrote, so a text that got old in one tab never takes the place of a newer one.
- While a field has text that is not saved, closing the page asks first. A text that the server refuses stays in its field, with the reason.
- What has several steps, such as creating a task and starting its session, is refused while there is no connection. It never finishes later by itself.

### Terminals

When the connection returns, the terminal asks for the text after the last position it has. If the server no longer keeps it, or started again since then (`run` in the answer), the terminal is cleared and filled again. A session that is resumed starts with the last size of its terminal. Then it sends its size. While lost, it takes no keys and says “Not connected”. A key with no answer is not sent again.

When no terminal is on the page, the connection sends `unwatch`.

### Fields that a screen clears

Five calls clear a field with `undefined`, and now send `null`: restoring a task in `TaskPanel.tsx`, the type in `TaskSettings.tsx`, and three moves in `lib/board.ts`. The connection does **not** change every `undefined` to `null`, because optional arguments use it too.

### Errors

A screen shows the message of `REFUSED`, the first problem of `INVALID_PARAMS`, and “Something went wrong” with the incident number for `INTERNAL`. `KEYS_LOCKED` opens the window that asks for the passphrase, only for something the person did, and then makes the same call again. What a page reads by itself does not open it.

## The address of each page

| Page | Address |
| --- | --- |
| Today | `/`, or `/c/acme` for one client |
| Task | `/c/acme/tasks/<id>`. `/tasks/<id>` also opens it, and changes to the full one |
| Backlog | `/backlog` or `/c/acme/backlog` |
| Closed, documents, client settings | `/c/acme/closed`, `/c/acme/documents`, `/c/acme/settings` |
| Areas | `/c/acme/areas`, and `/c/acme/areas/<id>` for one |
| New task | `/new` or `/c/acme/new`, with `?area=`, `?parent=` for a subtask and `?idea=` for a backlog item |
| New task in its own tab | `/new/<draft>` |
| New client | `/new-client` |
| Settings | `/settings` |
| Pair this device | `/pair#<code>` |

`lib/navigation/page.ts` has two functions, from page to address and back. There is no navigation library.

- An address never contains a token, the title of a task or the path of a file. It does have the id of the client, which is made from its name.
- The open document and the guide chosen for a new task stay in `history.state`, so Back and reload find them and a copied address does not say them.
- **Back skips what is done.** Leaving a form that was saved, or a task that was deleted, replaces its place in the history.
- **Back saves what you were writing.**
- **A task goes where it is now.** If it changed its client, the address changes. If it went back to the backlog, the backlog opens.
- A page that no longer exists shows Today, with a message.

`http://127.0.0.1:<port>` is the address that Hatstand prints and opens. `localhost` also works, but a browser keeps its storage apart, so it pairs as another device.

## What this device can do

```ts
type Capability = 'open-on-server' | 'reserved-shortcuts' | 'server-is-here';

type Platform = {
  can(capability: Capability): boolean;
  openLink(url: string): void;
  copyText(text: string): Promise<void>;
  readTextFile(options: { accept: string; maxBytes: number }): Promise<string | null>;
  notify(notice: { id: string; title: string; body: string; taskId?: string }): void;
  askBeforeLeaving(reason: 'unsaved-text' | 'terminal', on: boolean): void;
};
```

The answer comes from the server (`computerFeatures`), from `local` in the first message, and from the shell or the browser.

The screens use these as functions of `lib/platform`, and not as one object, so each one imports only what it needs.

| Today, in Electron | On the computer of the server | On another one |
| --- | --- | --- |
| Open in your editor | The server opens it | Hidden. Where it helps, “Copy path” |
| Open a client folder | The server opens it | Hidden |
| Open a link | The browser opens it | The same |
| Choose a folder or a file | A chooser in the page, with `listFolder`. You can also paste a path | The same. The folders are the ones of the **server** |
| Import an `.env` file | The browser reads the file, up to 1 MB | The same |
| New task in its own window | A new tab | The same |
| Notification | The browser, if you allow it | The same |
| Keep the computer awake | The server | The same, and the text says it is the computer of the server |
| Update the macOS app | Hidden | Hidden |

- Every tab of a device hears that the task of a New task tab was created. `task-created` says the draft, and only the tab that opened it shows the task.
- Changing the client of a task moves only the tab that did it.
- The New task tab opens empty on the click and receives its address after the draft is saved. A browser blocks a tab that opens later.
- The texts that say “this computer” or “while Hatstand is open” say what is true now: the computer of the server, and while the server runs.
- A file dropped outside a place that takes files does nothing. Otherwise the browser would open it instead of Hatstand.
- `refreshProtection` is called when the tab becomes visible, at most once every 10 seconds.

### Notifications

Off in a browser until you turn them on in **Settings**, because the browser needs your permission. With a shell they are on, as today. They need Hatstand open, and several tabs show only one. They have the title of the task, and a click opens it.

### Shortcuts

| Shortcut | Problem |
| --- | --- |
| New task: `⌘N`, or `Ctrl+Shift+N` on Linux | Opens a browser window |
| In the terminal, on Linux: `Ctrl+W`, `Ctrl+N`, `Ctrl+T` | `Ctrl+W` deletes a word for the agent, but **closes the tab** in a browser |

- A browser does not offer a shortcut it cannot receive. The button and the search list do the same.
- While you type in a terminal outside macOS, closing the tab asks first. The agent continues in any case.
- In Electron all the shortcuts work, and it does not ask.

## Serving the page

- The addresses of the files are absolute, so a page opened by a deep address finds them. Their names change with their content, and the browser keeps them. `index.html` is never kept.
- The rules against scripts of other sites go in a header: today's, plus `connect-src 'self'`, `frame-ancestors 'none'`, `base-uri 'none'`, `object-src 'none'` and `form-action 'none'`. Also `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`.
- Fonts come from the server. The terminal waits for its font before it measures its size.

## Other devices

- **Pair:** write the code, or open the link, and give the device a name. A device that lost its access pairs again on the same page, and saves then what was waiting.
- **Devices**, in Settings: the list, which one is this, when each was used, and **Remove**. A device that was removed is not heard any more, and the codes it made stop working.
- **Add a device:** shows a new code.
- **A note that changed in two places:** `saveTaskNote` can carry the text that the page read. If the note is another one now, the server answers `CONFLICT` and you choose which one to keep.
- **The same terminal on two devices:** its size follows the one that typed last. The server says the size with `session-size`, and the other shows it with a scroll.

The token is in the storage of the browser, for this address only.

## Electron as a shell

`apps/desktop` is one window that opens the address in `HATSTAND_SERVER_URL`, or `http://127.0.0.1:4317`. It pairs like any other device, and has no special permission.

`packages/contract/src/shell.ts`:

```ts
type HatstandShell = {
  version: 1;
  notify(notice: { id: string; title: string; body: string; taskId?: string }): void;
  onNotificationClick(listener: (taskId: string) => void): () => void;
  setWaitingCount(count: number): void;
};
```

The preload gives `window.hatstandShell`, and no longer `window.hatstand`. The shortcuts a browser keeps need no function: a page in Electron receives them.

| Protection | Rule |
| --- | --- |
| The window | Isolated, in a sandbox, with no Node, as today |
| Going to another address | Refused, also after a redirect. Today nothing refuses it |
| New windows | Only `/new/<draft>` of the server. A web link opens in the browser. The rest is refused |
| Permissions | Only notifications and writing to the clipboard |
| Closing with text not saved | Electron closes without a word, so the shell asks |

If the server is not running, the window says so, shows the command and has “Try again”. It does not start the server.

## The window of `pnpm hatstand`

Among other tabs, Hatstand is hard to find. These were the options to see it as an application:

| Option | For | Against |
| --- | --- | --- |
| **A browser with `--app=<address>`** (chosen) | Nothing to install, and `pnpm hatstand` opens it | Only browsers based on Chromium. The others use a tab |
| Installing the web app from the browser | An icon of its own. A local address needs no HTTPS | Each person installs it by hand, which is one more step to test a change |
| The Electron window | Its own icon and shortcuts | Another program to build, install and update |

Each browser keeps its own access, so the window is paired apart from the default browser. The server marks that device, and gives the link that pairs only when no marked device exists.

## Later: phones and tablets

Not part of this version. Nothing in it should make this harder. They will be changes to the same screens, never a second version of them.

| Problem | Change |
| --- | --- |
| The sidebar takes more than half the screen | A menu that opens over the page |
| The page has no `viewport` tag | Add it |
| The backlog and the board need dragging | Also “Move up”, “Move down” and “Move to” |
| Some things appear only with the mouse over them | Always visible on a touch screen |
| Small buttons | At least 44 pixels to touch |
| No Esc, Tab, Ctrl or arrows on the keyboard | A row with those keys above the terminal |
| The first load is heavy | The terminal and the editor load only when needed |

**What must work well on a phone:** see what needs you, read a task, answer an agent, start and stop a session, and write down an idea.

**Installing it** from the browser needs an icon, a small description file and HTTPS. It will not keep a copy of the data on the phone.

When notifications with the app closed arrive, they should say only “A session is waiting for you”, with no names.

## Risks

| Risk | What we do |
| --- | --- |
| Writing is lost when the connection drops | One place keeps it, and it is the first thing W1 tests |
| Browsers behave differently | Chromium is tested automatically. Firefox and Safari by hand |
| Someone takes your other computer | Remove it in Settings. It keeps its token and unsaved text, but no copy of client data |

## Decisions

| Id | Decision | By |
| --- | --- | --- |
| W-A | Electron is only another way to open the web app | Person |
| W-B | Shared code only through `packages/contract` | Person |
| W-C | Phones and tablets are for later | Person |
| W-D | Notifications with the app closed are for later | Person |
| W-E | One web app with thin shells | Team |
| W-F | Two functions for the addresses, without a library | Team |
| W-G | Only reads are sent again, and the texts that save by themselves | Team |
| W-H | The token is in the storage of the browser, not in a cookie | Team |
| W-I | The connection clears fields by name, and not every `undefined` | Team |
| W-J | Notifications are off in a browser until you turn them on, and on in Electron | Team |
| W-K | The Terminal tab is always open, and offers to start the session | Team |
| W-L | `pnpm hatstand` opens a window with no tabs, and nothing is installed | Person |
