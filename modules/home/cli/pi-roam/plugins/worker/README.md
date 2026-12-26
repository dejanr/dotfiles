# Worker

Schedules work from a project's Todos board for its project's worker session: a new issue or an issue moved to `todo` is
told to the session (as a plugin input, author `Worker`), and the session starts the work — a worktree, a tmux session
with `editor` (nvim) and `pi` (pi coding agent) windows, and the handoff prompt; it is told back when the coding agent
reports. No per-project configuration: the repository is the session's folder, the board the one picked.

- `dejan.worker.work` (`dejan__worker__work__start`, `__show`, `__set-status`, `__watch`, `__evidence`, `__pickup`,
  `__unpickup`): a work item — tmux session, worktree folder, branch, repo, Todos issue id, status. `start` makes the
  worktree `~/worktrees/<repo>/<branch>`, copies the repository's `.pi/` files the worktree lacks (its `model.json` for
  the directory-model extension, project skills and extensions), the tmux session (`editor` + `pi`), types the prompt
  into the pi window and records the work item (and watches it); `evidence` gathers the worktree's git facts and the
  coding agent's last transcript messages for the review.
- `dejan.worker.tools` (`dejan__worker__tools__sessions`, `__read`, `__send`, `__transcript`): the tmux bridge —
  list sessions and windows, read a window, type into it (bracketed paste), read the pi coding agent's transcript.
- `dejan.worker.watcher` (server-side): the loop that reads the watched coding agents' transcripts and tells the session
  when one reports back (an assistant message with text and no tool call).
- `dejan.worker.picker` (server-side): the loop that gives every project with a Todos board its worker (a session named
  `Worker` under the project, Participant at the project for its agents, the board picked), lists the board's issues
  (`dejan.todos.issue`), reads their `status`, and tells the worker session of a new issue and of one moved to `todo`
  (to schedule the work).

The review itself — reviews, lessons, the review loop doc — is the **Review** plugin (`dejan.review`); the board the
**Todos** plugin (`dejan.todos`). All three live in this repository (`modules/home/cli/pi-roam/plugins/`) and are
installed together by `modules/home/cli/pi-roam.nix`.

## Develop

From the repository root (`modules/home/cli/pi-roam/plugins/`):

```sh
npm install --ignore-scripts
npm run format
npm run check   # needs Node 26.15.1+ for `pi-roam plugin check` (the flake's node, not the system one)
npm test
npm run test:page
```
