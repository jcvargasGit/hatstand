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
