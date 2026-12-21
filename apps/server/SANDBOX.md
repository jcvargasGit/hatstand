# The sandbox

```bash
pnpm server:sandbox
```

It starts the server at <http://127.0.0.1:4318> with a made-up client, and with everything outside replaced by a stand-in on this computer. It needs no internet, no account and no real key. Its data is in the temporary folder of the computer. Add `--fresh` to start over. It does not read `.env.local`.

It proves that our code is right for the answers we expect. It does not prove that GitHub answers like that.

## The tokens

Paste one of these where Hatstand asks for a token. They work for GitHub, GitLab and Jira.

| Token | What happens |
| --- | --- |
| `sandbox-good` | It works, and does not expire |
| `sandbox-short` | It works, and expires in 3 days |
| `sandbox-slow` | It works, and takes 3 seconds to answer |
| `sandbox-expired` | It is rejected, as one that expired |
| `sandbox-forbidden` | It is accepted, and has no permission for anything |

Any other token is rejected.

## What each service has

| Service | Where | What is inside |
| --- | --- | --- |
| GitHub | Owner `acme` | The repositories `api`, `web` and `docs` (archived), and two issues assigned to you |
| GitLab | Group `acme` on gitlab.com | The repositories `tools` and `platform/deploy`, and one issue |
| Jira | `JIRA_SITE=acme.atlassian.net`, with any `JIRA_EMAIL` | The issues `ACME-1` and `ACME-2` |
| A photo | `https://images.example.com/acme.png` | One pixel |

- **Downloads** use the real git, from repositories on this computer. Any other address is closed.
- **A pushed branch is a pull request.** Its check fails when the last commit says "fail", and it is merged when `main` has it.

## The editor and the desktop

Nothing opens. What the server would have opened is written in `log/opened.txt`, in the folder of the sandbox.

## The fake agent

It is always signed in, unless there is a file named `.sandbox-signed-out` in its home folder. In a session it repeats what you type. These orders do something else:

| Type | What it does |
| --- | --- |
| `/copy api` | Asks Hatstand for a copy of that repository, and works there from then on |
| `/write notes.txt Some text` | Writes a file in the repository |
| `/push Pay faster` | Commits everything with that message, and pushes the branch |
| `/lines 500` | Writes 500 lines |
| `/ask` | Waits for you, as when it needs permission |
| `/size` | Says the size of the terminal |
| `/exit` | Ends |

It also answers the chat of the backlog and improves descriptions. With the word "slowly" in the question it takes 5 seconds, and with "badly" it fails. Each launch is written in `log/launches.jsonl`, with the names of its variables and never their values.

## Try it by hand

1. Open the link it prints.
2. In the settings of Acme, connect GitHub with the owner `acme` and the token `sandbox-good`. Download `api` and `web`.
3. Change the token for `sandbox-expired` and check it. The key is marked as rejected.
4. Press the button that brings in issues. Two arrive.
