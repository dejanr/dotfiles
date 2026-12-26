## [0.1.0]

### Added

- First version.
- Review tools (`dejan__review__tools`): list tmux sessions and windows, read a window, type into it (bracketed paste), read the pi coding agent's transcript for a window's folder.
- Work items (`dejan.review.work`): `start` makes the worktree, the tmux session (`editor` running nvim, `pi` running the coding agent) and hands the prompt over; `show`, `set-status`, `evidence` and `watch`.
- Reviews (`dejan.review.review`) and lessons (`dejan.review.lesson`) with their tools, pages and the review loop doc (`dejan.review:review-loop`).
- The watcher (`dejan.review.watcher`): tells a Pi session when a watched coding agent reports back.
