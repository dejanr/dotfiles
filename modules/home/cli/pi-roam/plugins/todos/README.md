# Todos

A kanban board where people and agents collaborate on issues and organize ongoing work.

## What it adds

- **Issue** (`dejan.todos.issue`): a card with a status column (Backlog, Todo, In progress, Review, Done), a priority
  (Low, Medium, High, Urgent), an assignee and a description. Its view has pickers for the column and priority and
  fields for the assignee and description; the issue's name is its title.
- **Todos board** (`dejan.todos.board`): a project — a workspace that holds issues and chats (sessions below it). Its
  view lists its chats, its issues as five columns of cards (from this board and above), and has "New issue" (the
  issue's make form; `c` or the command menu on a board) and "New chat" (the coding app's start composer, making a
  session in this board). A card links to
  its issue and, with Write, moves one column back or forward.
- **In the coding app's rail**: a Todos group (order 20, between Pinned and Places) listing the reader's top-level
  boards as rail rows, so a press opens the board in the coding app with the rail (desktop sidebar or phone drawer)
  beside it; the Places tree shows each board with its chats below it. Board rows carry the board's icon.
- **Agent tools** (`dejan__todos__issue`): `make`, `read`, `move`, `assign`, `set-priority`,
  `set-description` — the session's agents make and work on issues as the people they act for. An agent in a chat
  below a board holds Participant on the board's issues, so it can work on that project's board.

## How it fits Pi Roam

- `contract.ts`: kinds, schemas, view ids and ticks, shared by every host.
- `store.ts`: the plugin's table, one row per issue, keyed by the thing's id.
- `server.ts`: the server facet — the issue kind (`thingServer`), its `making`/`deleted` hooks and the board
  workspace kind (`workspaceServer`).
- `worker.ts`: the worker facet — the issue kind's agent tools (`thingTools`), each opening its issue for the call.
- `web.tsx`, `board.tsx`, `issue-view.tsx`, `issue-make.tsx`, `coding.tsx`: the page facet — kinds' views and
  make forms, the coding rail group and row look, texts.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```
