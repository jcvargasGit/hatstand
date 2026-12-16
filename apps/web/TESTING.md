# Test the web app by hand

`pnpm test:browser` runs the same flows by itself, in a Chrome with no window. To try them yourself:

```bash
pnpm server:start
```

Open the link it prints. It pairs your browser, once. `pnpm server:pair` prints a new one.

To change the screens and see it at once, use `pnpm web` instead.

## Phase W1: the connection

1. Create a client and a task.
2. Stop the server with Ctrl+C. A line at the top says that the connection was lost, and the page stays.
3. Rename the task. The line says that what you wrote is kept. Go to another page.
4. Try to archive a task. It is refused with a message.
5. Start the server again. The line goes away, and the task has its new name.

## Phase W2: using it every day

`pnpm test:browser` checks the addresses, the main flows and the New task tab. Start the sandbox with `pnpm server:sandbox` and try these in Chrome, Firefox and Safari, because only Chromium is automatic:

1. Open a task, reload, press Back, and open its address in another tab.
2. Write in a task, and press Back without leaving the field. The text is saved.
3. Every shortcut: search, next task waiting, backlog, settings, the three views of a task and the full screen of the terminal. New task has no shortcut in a browser, because the browser keeps it.
4. On Linux, type in a terminal and press Ctrl+W. The browser asks before it closes the tab.
5. Turn the notifications on in **Settings**, go to another program, and let the agent of a task wait for you. There is one notification, also with two tabs open, and a click opens the task.
6. Protect the keys with a passphrase, start the server again, and save a key. The page asks for the passphrase and then saves the key.
7. Drop a file on the page, outside an editor. Nothing happens.

## Phase W3: another computer

`pnpm test:browser` does this with two browsers, one of them through an address with HTTPS. By hand, with a real second computer:

1. On the second one, the buttons that open your editor are not there, and the folders have **Copy path**.
2. Open the same terminal on both. It takes the size of the one that types.
3. Write the note of a task on both at once. The second one asks which one to keep.
4. Remove the second computer in **Settings**. It loses its access at once.

## Phase W4: the window

`pnpm test:e2e` does this with the window hidden. By hand, with `pnpm server:start` in one terminal:

1. Run `pnpm dev`. The window asks for a code: `pnpm server:pair` gives one.
2. Have the same task open in the window and in a browser. What you change in one shows in the other.
3. Follow a web link. It opens in your browser, and the window stays where it was.
4. Let an agent wait for you with the window behind another one. The notice opens its task, and the icon shows how many wait.
5. Stop the server and reload the window. It says that there is no server, with the command to start it and **Try again**.
