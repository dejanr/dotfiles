# Issue tracker: Jira + local Markdown

Jira is the team-facing tracker; local Markdown is the private tracker for this clone. Git hosting is independent of this choice.

## Routing

- Use Jira for epics and tickets the team needs to see, coordinate or track. Read current scope and share meaningful progress, blockers and status changes through the `jira-tickets` skill.
- Use local tickets for investigations, experiments, internal implementation slices and private planning. Default new work to local unless team publication is requested or agreed.
- Existing tickets stay on their original tracker. Internal tickets may reference a Jira epic or ticket without creating a Jira issue. Ask before moving local work to Jira; retain a link to the published issue in the local file.
- For Jira writes (including comments, labels, assignments and transitions), follow the `jira-tickets` approval gate. Show the exact proposed changes and wait for approval before publishing. Verify the result; never infer write approval from a local status change.

## Local conventions

Resolve the storage root using `git rev-parse --path-format=absolute --git-common-dir`. Local issues live at `<git-common-dir>/pi/issues/<epic-key>/`, shared across worktrees and outside the tracked repository.

- Purely local epics use a unique `local-<kebab-case-slug>` key. For internal work under a Jira epic, use its Jira key as the directory name.
- `spec.md`: local epic scope, acceptance criteria, status and optional Jira parent link. Under a Jira epic, link to its scope instead of copying it.
- `issues/<NN>-<slug>.md`: one file per ticket, numbered from 01 within the epic. Refer to it as `local:<epic-key>/<NN>`.
- Each ticket has a title, scope, acceptance criteria, `Blocked by:` references, `Status:` (see `triage-labels.md` if present), and optional Jira links. Append comments under `## Comments`. Reserve the next unused ticket number; do not renumber existing tickets.
- Read the latest file before editing; preserve other sessions' changes. Local files are not committed, pushed or synchronized across clones. Use the epic ledger skill for branch dependencies and cross-worktree memory.

## When a skill says "publish to the issue tracker"

Apply the routing rules first. For local work, write the spec or one file per ticket under the epic directory. For team work, confirm Jira destination, issue type, parent, labels and scope with the user; use `jira-tickets` to draft, approve and publish. Resolve dependency references to actual ticket IDs.

## When a skill says "fetch the relevant ticket"

Jira keys and URLs resolve through `jira-tickets`. Local references resolve to the corresponding file by epic key and ticket number. Read the ticket and comments, and follow its parent reference for scope. Ask if a reference is ambiguous.

## Listing and triage

For private work, enumerate local epic and ticket files and update their status and comments. For team work, scope Jira searches to the confirmed project or epic and use its labels and workflow transitions. If a request spans both trackers, show separate queues with tracker-qualified references. Completion of a local ticket does not automatically close or transition its linked Jira issue.

## Wayfinding operations

Default new maps to local; use Jira only for a team-facing map agreed with the user. Keep a map and its decision tickets on the same tracker.

- **Map:** local `map.md` in the epic directory; for Jira, an epic (or agreed parent issue) with the map body.
- **Child ticket:** local `issues/<NN>-<slug>.md` with `Type:` and `Status:`; for Jira, a child issue of the agreed type, with the map reference and wayfinder type label.
- **Blocking:** local `Blocked by:` references; for Jira use existing blocking links where supported, otherwise explicit references. Every blocker must be resolved before a ticket is unblocked.
- **Frontier:** open, unblocked, unclaimed children in map order.
- **Claim:** set local status to claimed before working; for Jira, assign the ticket after approval.
- **Resolve:** record the answer and resolved status in the local ticket, or draft a Jira answer and status transition for approval. Append a brief decision pointer to the map. Jira map edits also require approval.
