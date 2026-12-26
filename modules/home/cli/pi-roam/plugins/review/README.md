# Review

Reviews of the work items a worker hands to coding agents: records a review with its verdict and findings, and keeps
lessons (best practices, decisions, architecture) for the next review.

- `dejan.review.review` (`dejan__review__review__record`, `__show`): a work item's id, a verdict (`approve`, `changes`
  or `decide`) and Markdown findings.
- `dejan.review.lesson` (`dejan__review__lesson__make`, `__show`): a best practice, decision or architecture fact with a
  repository scope, listed with `pi__things__workspace__things` (kind `dejan__review_lesson`).
- `docs/review-loop.md` (read as `dejan.review:review-loop`): the loop — read the repository's rules and lessons, gather
  the evidence (`dejan__worker__work__evidence`), validate every claim, send fixes to the coding agent
  (`dejan__worker__tools__send`), record the review, close the work item, keep what was learned as lessons.

The work items, the tmux bridge, the watcher and the board picker live in the **Worker** plugin (`dejan.worker`); the
board itself in the **Todos** plugin (`dejan.todos`). All three are in this repository
(`modules/home/cli/pi-roam/plugins/`) and installed together by `modules/home/cli/pi-roam.nix`.

## Develop

From the repository root (`modules/home/cli/pi-roam/plugins/`):

```sh
npm install --ignore-scripts
npm run format
npm run check   # needs Node 26.15.1+ for `pi-roam plugin check` (the flake's node, not the system one)
npm test
npm run test:page
```
