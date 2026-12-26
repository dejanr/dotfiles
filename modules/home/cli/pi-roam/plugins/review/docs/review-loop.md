# The review loop

How a Pi Roam session's agent reviews the work of a coding agent that runs in a tmux session:
what to read, what to check against the evidence, how to answer, and what to keep for the next time.

## The pieces

- A **work item** (`dejan.worker.work`): one task handed to a coding agent in a worktree and a tmux session. Its tools
  are in `dejan__worker__work`: `start` makes it, `show` reads it, `set-status` moves it (`working` → `review` → `done`),
  `evidence` gathers the facts for a review.
- The **coding agent** runs the `pi` CLI in the tmux session's `pi` window (its editor is nvim in the `editor` window).
  `dejan__worker__tools` drives it: `sessions` lists the tmux windows, `read` shows a window, `send` types into the
  `pi` window, `transcript` reads the agent's own messages for the worktree's folder.
- A **review** (`dejan.review.review`): one recorded review of a work item. Its tools are in `dejan__review__review`:
  `record` writes one (verdict and findings), `show` reads one.
- A **lesson** (`dejan.review.lesson`): a best practice, decision or architecture fact learned from review work. Its
  tools are in `dejan__review__lesson`: `make` records one, `show` reads one. List them with
  `pi__things__workspace__things` (kind `dejan__review_lesson`).
- The **watcher** (`dejan.worker.watcher`, server-side): `start` registers the work item's coding agent for the
  session; every few seconds the server reads the watched coding agents' transcripts and, when one **reports back**
  (ends a turn with a message and no tool call: an answer, a report, a question), sends that message into this
  session as a plugin input (`Review`) — the next step of the loop below starts from it without a person relaying.
  `dejan__worker__work__watch` re-registers a work item if needed; moving the work item to `done` stops the watch.
- The **picker** (`dejan.worker.picker`, server-side): every few seconds the server lists the board's issues
  (`dejan.todos.issue`), reads each one's `status`, and tells the project's **worker session** as a plugin input
  (`Worker`): a new issue with its status (to define and refine it), and an issue moved to `todo` to schedule the work
  (`dejan__worker__work__start`, with the issue as `issue`, `repo` left out: the worker's folder) and move it to
  `in-progress` (`dejan__todos__issue__move`). No setup by a person: a project that has a Todos board gets a session
  named `Worker` under it (made when absent), Participant at the project for its agents, and the board picked for it.
  `dejan__worker__work__pickup` / `__unpickup` pick and unpick a board by hand; a session's agents need a role at the
  board's place to read and move its issues.

## The loop

A report from the watcher starts the loop at step 3 (the coding agent's message is the claim to validate); an issue
from the picker starts it at step 1 (the work item is started first); a person's request to review starts it at step 1.

1. **Pick up the work.** Read the work item (`dejan__worker__work__show`), and the issue or description it names when
   there is one. Move its status to `review` if it is not there yet.
2. **Read the rules.** Before judging anything, read what says how this repository does things:
   - `AGENTS.md`, `CONTEXT.md`, `docs/agents/`, `docs/adr/` and `.pi/skills/` in the worktree's repository;
   - the skills of the machine (`~/.agents/skills/`, e.g. `code-review`, `ste-writing`, `typescript-best-practices`);
   - the lessons that apply: every lesson whose `scope` is empty or the repository's folder name
     (`dejan__review__lesson__show` each).
   A finding that contradicts a documented rule is a strong finding: quote the rule.
3. **Gather the evidence** (`dejan__worker__work__evidence`): the branch, HEAD, the merge-base with the base branch,
   the commits since it, the uncommitted entries (`git status --porcelain`), the diff from base, and the coding agent's
   last transcript messages.
4. **Validate the claims.** Read the coding agent's last report and compare every claim with the evidence:
   - what it says it changed: is it in the diff, in the right files, complete?
   - what it says it ran and passed: do the transcript's tool results show the command and its passing output? A claim
     of a test run with no tool result, or with a failing result, is not evidence.
   - what it says is missing or left for later: is that named, and acceptable?
   - read the diff itself: correctness, tests for the business logic changed (small, no coverage aim), conventions,
     documentation that must follow the change (`MIND_MAP.md`, `CONTEXT.md`, ADRs), secrets or credentials, risky
     shortcuts.
   When you need more of the coding agent's story than `transcript` shows, use a bigger `limit`, or `read` its window.
5. **Ask for the fixes.** Send the coding agent one message with `dejan__worker__tools__send`: the findings that must
   change, each with the file, the problem and what to do instead, and what to report back (what it changed, which
   commands it ran and their results). Then wait for its reply: poll `transcript` (its newest messages) and
   `read` its window until it reports back (a quiet window and a new assistant message). Re-validate the new evidence
   and repeat until the work holds or a person's decision is needed.
6. **Record the review** (`dejan__review__review__record`) with a verdict:
   - `approve`: the work holds; what remains is the person's merge.
   - `changes`: something still fails or is missing; name it in the findings.
   - `decide`: a person must decide (a design question, a trade-off, a rule the documents do not settle).
   Findings go in Markdown: what was checked (the evidence and the rules), what holds, what changed after the
   feedback rounds, what still needs a person and why. Keep it short enough to read in a minute, with links to files
   and lines.
7. **Close it.** Ask the person what the review needs (`pi__things__workspace__ask`) when the verdict is `decide`, or
   report the review back to them: the verdict, the link to the review item and the work item, one line per finding.
   When the work is done (approved and merged, or the person says so), move the work item to `done`.
8. **Keep what was learned.** When the review found a rule that will come up again, a decision taken, or a fact about
   the architecture that is not written down yet (`dejan__review__lesson__make`): a short title (`name`), the rule,
   why, the repository's folder name as `scope` (empty: every repository), the topic (`practice`, `decision` or
   `architecture`) and the work item id as `source`. Leave out one-off details of this branch.
