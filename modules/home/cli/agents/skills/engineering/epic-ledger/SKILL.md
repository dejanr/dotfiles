---
name: epic-ledger
description: Discover and maintain shared epic memory on worktree session start, when creating or changing a branch stack, or when recording cross-worktree findings and decisions.
---

# Epic ledger

## Discover before implementation

1. Resolve the shared Git directory (`git rev-parse --path-format=absolute --git-common-dir`), branch and checkout path. The ledgers live at `<git-common-dir>/pi/epics/<epic-key>.md`.
2. Read `worktrees.md` and `issue-tracker.md` from `<git-common-dir>/pi/agents/`, falling back to `docs/agents/` for missing files. Use `git worktree list --porcelain` to discover existing checkouts regardless of location. Find a ledger by exact branch name, then by ticket reference or epic key in the branch or directory name.
3. If unmatched, resolve the ticket's parent epic through the configured tracker. For local tickets use the local naming convention and recorded epic key; for Jira normalize the key to uppercase and use the `jira-tickets` skill. Explicit user context takes precedence over inferred keys.
4. Read the matching ledger. If membership is ambiguous or lookup fails, surface the uncertainty. If there is no epic, continue normally. Create a missing ledger when starting work on an epic.

## Format

One local ledger per epic, shared by all worktrees:

```markdown
# <epic-key>: <title>

## Stack

- <ticket> | branch: <name> | base: <branch/ref> | base commit: <sha> | PR/MR: <link> | status: <status> | next: <action>

## Findings

- <ticket/branch>: <finding or hypothesis> — <evidence/reference>

## Decisions

- [open | accepted | superseded] <question/decision> — <options or rationale>; <evidence/ADR link>
```

Use one stack entry per branch. Register new worktrees when created; verify branch ancestry against Git, especially after rebases or merges.

## Name stacked branches

- Number branches in stack order with a two-digit, zero-padded number so branches and worktree directories sort in stack order: `<ticket>-NN-<short-description>`, e.g. `ctf-9996-01-local-e2e-cleanup` and `ctf-9996-02-shared-page-cache-key`. `01` sits on the base branch; every later branch sits on the previous number. Use the same slug for the worktree directory and the branch, with the repository's branch prefix (e.g. `feature/`).

## Maintain

- Record findings, constraints, pitfalls and decisions relevant to other worktrees. Label hypotheses explicitly; retain superseded decisions with a reference to their replacement.
- Re-read the ledger before changing dependencies, making shared decisions or updating entries. Apply targeted edits to preserve other sessions' entries. If a concurrent change conflicts, reconcile before proceeding.
- Update affected entries when branch bases, reviews, findings, decisions or task status change. Keep next steps actionable.
- The configured tracker owns ticket scope and status; ADRs own durable architecture. Link to those sources rather than duplicating them. A ledger update is local memory, not permission to publish anything to a team tracker.
- The Git common directory is local to the clone, not versioned or synced to a remote. Keep credentials and unrelated conversation history out of ledgers.
