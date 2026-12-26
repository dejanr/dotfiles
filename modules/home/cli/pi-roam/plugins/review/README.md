# Review

Hands off issues to coding agents in tmux, reviews their work against evidence and best practices, and captures decisions.

First slice: the bridge to the coding agents running in tmux sessions (`pi` CLI windows beside nvim), as agent tools
under `dejan__review__tools`:

| Tool | What it does |
| --- | --- |
| `sessions` | Lists the tmux sessions and windows on the conversation's machine: session, window index, name, running program, folder. |
| `read` | Captures what a tmux window shows (its screen and history above it). Left out, `window` is the one named `pi`. |
| `send` | Types text into a tmux window as a bracketed paste, then Enter; multi-line prompts stay one input for the pi CLI's editor. |
| `transcript` | Reads the pi coding agent's own session transcript for a window's folder (`~/.pi/agent/sessions/--<cwd>--/*.jsonl`): last messages with their text and tool calls. |

Second slice: the work item kind `dejan.review.work` (a task handed to a coding agent: tmux session, worktree folder,
branch, repo, Todos issue id, status) and its tools under `dejan__review__work`:

| Tool | What it does |
| --- | --- |
| `start` | Makes the worktree `~/worktrees/<repo>/<branch>`, a tmux session named after it with an `editor` window running nvim and a `pi` window running the pi coding agent there, types the handoff `prompt` into the pi window, and records the work item. |
| `show` | Reads a work item's fields. |
| `set-status` | Moves a work item between `working`, `review` and `done`. |
| `evidence` | Gathers a work item's evidence for review: branch, HEAD, merge-base with the base branch, commits, `git status --porcelain`, the diff from base (bounded) and the coding agent's last transcript messages. |

Third slice: the review loop (`docs/review-loop.md`, read as `dejan.review:review-loop`): the review kind
`dejan.review.review` (`dejan__review__review__record`, `__show` — a work item, a verdict `approve`/`changes`/`decide`
and Markdown findings) and the lesson kind `dejan.review.lesson` (`dejan__review__lesson__make`, `__show` — a best
practice, decision or architecture fact with a repo scope, listed with `pi__things__workspace__things`). The doc walks
the loop: read the repo's rules and lessons, gather evidence, validate every claim against it, send fixes to the coding
agent, record the review, close the work item, keep what was learned as lessons.

Fourth slice: the watcher (`watcher.ts`, contract `dejan.review.watcher`). `start` registers the work item in the
plugin's watch table for the session; a loop on the server reads the watched coding agents' transcripts, and when one
ends a turn with a message and no tool call it sends that report into the session's main conversation as a plugin
input (`SessionControl.send`, author `Review`), so the review loop starts without a person relaying. The watch keeps
the time of the last told message (told once), `dejan__review__work__watch` re-registers, `done` unwatches.

Fifth slice: the picker (`picker.ts`, contract `dejan.review.picker`). `dejan__review__work__pickup({ workspace,
repo? })` registers a Todos board for the session; the server loop lists the board's issues (`dejan.todos.issue`) and,
for each issue the session was not told of yet, sends it into the session as a plugin input (`Review`) — the agent
reads it, and if it is in `todo`, starts the work (`dejan__review__work__start`) and moves the issue to `in-progress`.
`dejan__review__work__unpickup` stops picking a board.

The tools are behind code mode and switchable per place in Settings (the plugin's tools kind, one switch per tool,
`Use` gives the agents those switched on).

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check   # needs Node 26.15.1+ for `pi-roam plugin check` (the flake's node, not the system one)
```

## Use

`modules/home/cli/pi-roam/plugins.nix` packages this folder for the Pi's own plugin root
(`~/.config/pi/server/<name>/plugins/review`): the manifest, the TypeScript facets and the docs, without the
development files (`package.json`, lockfile, tsconfig, biome, tests, node_modules). The running Pi loads it by Apply
with no `npm install` and no per-plugin install; a rebuild (`nixos-rebuild switch`, `nix-darwin`) installs it on every
machine. After editing the plugin here, rebuild to see the change on the Pi.
