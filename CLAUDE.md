# Working in this repository

Rules for coding agents, such as Claude Code. People should read [CONTRIBUTING.md](CONTRIBUTING.md), which also applies to agents.

## Do not interrupt the person

Do not open a visible Hatstand window while the person is working.

- Test with `pnpm test`, `pnpm test:browser` and `pnpm test:e2e`. The browser and the window of the tests stay hidden.
- Start the server yourself only with a throwaway `HATSTAND_HOME`, or with `pnpm server:sandbox`. Start the window only with `HATSTAND_HEADLESS=1` too.
- Use `pnpm dev`, `pnpm start` or `HATSTAND_SHOW_WINDOW=1` only when the person asks to see the window.

## Do not touch real data

- The server uses `~/.hatstand-server-dev`, unless `.env.local` names another folder, which can be the real one. A `HATSTAND_HOME` in the terminal turns that file off, so always set a throwaway one, also for `pnpm server:token` and the other commands.
- `pnpm dev` keeps what the window remembers in `~/.hatstand-dev`. The data the person works with is in `~/.hatstand`, so never point a test at that folder.
- Never run `pnpm server:backup`, `pnpm desktop:export-keys` or `HATSTAND_REAL_DATA=1` on the folder of the person. Test them with a made-up one.
- `pnpm dev:sync` replaces the data in `~/.hatstand-server-dev` with a copy of the real one. Run it only when the person asks, and keep safe mode on there.
- Keep safe mode on when you start the server outside a test.
- Never write real client names, keys, tickets, internal URLs or documents in this repository. Use made-up data such as `acme` and `example.com`.
- Never bypass git hooks with `--no-verify`.

## Before you finish

Run `pnpm lint`, `pnpm type-check` and `pnpm test`, and run `pnpm test:browser` when behavior changes and `pnpm test:e2e` when `apps/desktop` changes. Report what you ran and what failed.

Keep macOS and Linux working, and read [Architecture](docs/architecture.md) before changing the structure.
