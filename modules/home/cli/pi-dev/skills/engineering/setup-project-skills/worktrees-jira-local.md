# Worktrees

Use the `epic-ledger` skill before implementing epic work, when creating or changing branch stacks, and when sharing findings or decisions across worktrees.

- Jira epic ledgers use the Jira epic key; purely local epics use their `local-<slug>` key.
- Internal tickets under a Jira epic use that epic's ledger alongside its Jira tickets.
- Use the global worktree location convention (`~/worktrees/<project>/<ticket>-<description>` by default). For local tickets, include the epic key and ticket number in the lowercase checkout and branch slug, e.g. `local-cache-01-prototype` for `local:local-cache/01`, or `local-ctf-10020-01-prototype` for `local:CTF-10020/01`. Resolve local references against the configured local issues directory before interpreting embedded Jira keys.
- Register each epic worktree's branch and base in its ledger when creating it.

See `issue-tracker.md` for local ticket storage and publication rules.
