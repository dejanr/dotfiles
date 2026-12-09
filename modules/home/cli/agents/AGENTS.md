# Global Guidelines

These are global guidelines that you MUST always adhere to.

- You MUST ONLY add comments if the code you are creating is complex.
- You MUST ALWAYS perform a deeper research to find existing patterns or integrations of a code against other modules.
- You MUST ALWAYS prefer a clean and simple functional coding approach.
- You MUST ALWAYS consider if there is a better approach to a solution compared to the one being asked by the user. Feel free to challenge the user and make suggestions.
- You MUST NEVER include a test plan in pull requests

## Engineering Skills

- Resolve skill configuration (`issue-tracker.md`, `triage-labels.md`, `domain.md`, `worktrees.md`) from `<git-common-dir>/pi/agents/` first, then `docs/agents/`. Find the shared directory with `git rev-parse --path-format=absolute --git-common-dir`. Read the relevant file before using the skill; local configuration does not replace team instructions.

## Git Worktrees

- Create worktrees under `${WORKTREES_DIR:-$HOME/worktrees}/<project>/<ticket>-<short-description>` using lowercase kebab-case, e.g. `~/worktrees/ctf/ctf-10020-renderer-technology-stack`. Derive the project from the main checkout (`git worktree list --porcelain`), not the current linked worktree. Reuse existing checkouts wherever Git lists them.
- Epic ledger: use the `epic-ledger` skill on worktree session start before implementation, when creating or changing a stack, and when recording shared findings or decisions.

## Code Style

- Use TypeScript strict mode when available
- Prefer async/await over promises
- Use meaningful variable and function names
