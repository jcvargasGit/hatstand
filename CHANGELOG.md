# Changelog

Notable changes to Hatstand are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- First public version, run from source on macOS and, as an experiment, on Linux.
- Contribution, security and conduct policies, with CI on macOS and Linux.
- **Send back to backlog**, in an open task, moves a task that is not defined yet out of your tasks.
- **Open in new window** moves the New task form to a window of its own, with everything you wrote and chose.
- The first prompt of a task is sent without waiting for Enter. A setting in Settings turns this off.
- **Agent work**, beside the terminal: the repositories of the task, the files the agent changed and created, and its documents. Each one opens in your editor, and the list updates while the session runs.
- A button for each repository of a task that opens it in your editor, named after it. A task with its own copy offers the copy and the original repository.
- The guide **Investigate a topic**, for an open investigation that ends with a Markdown file in the folder of the task's area.
- Drag the right edge of the sidebar to change its width, or use the arrow keys on it. Double-click it for the usual width.
- A **+** beside each guide in the sidebar opens New task with that guide chosen.
- **Create a single task**, in the backlog, keeps everything you wrote as one item and shows how it will look first. It replaces **Keep as one task**.
- The note beside the terminal has the formatting toolbar and the **Markdown** button of the other Markdown fields.
- **Epics with subtasks**: a **+** on the row of a task in the sidebar creates a subtask of it, and **Epic**, in Task settings, sets, changes or removes the epic of a task. **Epics**, in each client of the sidebar, lists every epic with all its subtasks, open and closed, and says how many are closed, such as 1/3. In **Tasks**, a subtask names its epic. An epic is ready to close only when every subtask is closed, and deleting, closing or archiving an epic does the same to its subtasks, after a warning.
- Markdown shows tables, checklists, crossed-out text, footnotes, code with colors and **Mermaid diagrams**, in every preview and in the text fields. A table or a diagram in a text field turns into its Markdown when you enter it. The toolbar has buttons for crossed-out text, a quote, a code block, a table and a diagram, and a code block has **Copy code**.
- Files of code in **Documents** show their colors.
- **Default model** for a client, in its Agent step, and **Model** for a task. With neither, the agent uses the model of its account or its own default.
- `pnpm hatstand` opens Hatstand in a window with no tabs when there is a browser based on Chromium. `HATSTAND_BROWSER=default` keeps the tab.
- The client and the guide of the tasks you see stay at the top of the sidebar while you scroll.
- Hatstand has an icon, in the tab of the browser and in the desktop app.
- The server and its commands read their settings from `.env.local`, so `pnpm server:token`, `server:pair` and `server:devices` find the server that `pnpm hatstand` started. When there is none, they say where they looked.

### Changed

- The Inbox is now called Backlog. The shortcut is the same.
- New task opens in the side panel, with the title and description on the left, the settings on the right and the buttons at the bottom.
- **Make it a task**, in the backlog, opens the same form with the item filled in, and saves that same item as a task.
- The **Details** tab of a task is now **Task settings**, and nothing appears in both Overview and Task settings. The shortcut is the same.
- The sidebar shows the task you used last first, and its guide first. What an agent does on its own does not move a task.
- A task in the sidebar shows its title first, with its number on the line below, and its flag and state share one column.
- The sidebar groups the tasks of each client by guide, also under **Needs you**. Tasks with no guide are under **Not classified**.
- The guides you use most come first when you choose one.
- The name of a guide in the sidebar stands out from its tasks, which are indented under it.
- Links have one color for the light theme and one for the dark theme, instead of the color of the client.
- A guide step the agent finished shows ✓, also when it finished several or a later one. The finished steps are kept with the task.
- On Linux, Hatstand refuses to save keys when there is no secret store, instead of protecting them with a fixed password.

### Fixed

- The terminal could show output twice when it arrived while the terminal was loading.
- Shift+Enter added a line in the terminal and also moved the task to Working, as if you had answered the agent.
- With Ctrl+Shift, the shortcuts with a number or a comma did nothing.
- A link in a Markdown editor was dark blue, which could not be read on a dark background.
- In a small window, the note beside the terminal had no room to write under its toolbar.
