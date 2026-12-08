import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { hunkArgs, summarizeDiff, worktrees } from "./worktree.ts";

const exec = promisify(execFile);
const createWorktree = fileURLToPath(new URL("../../../tmux/new-worktree.sh", import.meta.url));

test("counts tracked lines and untracked paths separately", () => {
  assert.equal(summarizeDiff("12\t4\tfile.txt\n0\t2\tremove.txt\n-\t-\tbinary\n", "with\nnewline\0second\0"), "+12 −6 ?2");
});

test("linked checkouts inherit their topic and use their recorded Git base", async () => {
  const sandbox = await mkdtemp(join(tmpdir(), "session-topic-"));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", TMUX: "" };
  const repo = join(sandbox, "shop");
  const checkoutRoot = join(sandbox, "worktrees", "shop", "checkout-fix");
  const git = async (cwd, ...args) => (await exec("git", args, { cwd, env })).stdout.trimEnd();
  const repoState = worktrees(async (command, args, options) => {
    try {
      const { stdout, stderr } = await exec(command, args, { ...options, env });
      return { code: 0, stdout, stderr, killed: false };
    } catch (error) {
      return { code: error.code, stdout: error.stdout, stderr: error.stderr, killed: false };
    }
  });

  try {
    await git(sandbox, "init", "-q", "-b", "main", repo);
    await git(repo, "config", "user.name", "Session Topic Test");
    await git(repo, "config", "user.email", "test@example.invalid");
    await writeFile(join(repo, "tracked.txt"), "old\n");
    await git(repo, "add", ".");
    await git(repo, "commit", "-qm", "initial");
    await git(repo, "switch", "-qc", "parent");
    await writeFile(join(repo, "parent.txt"), "excluded from checkout review\n");
    await git(repo, "add", ".");
    await git(repo, "commit", "-qm", "parent");
    const base = await git(repo, "rev-parse", "HEAD");
    const helperEnv = { ...env, WORKTREES_DIR: join(sandbox, "worktrees") };
    const externalCheckout = join(sandbox, "elsewhere", "parent-checkout");
    await git(repo, "switch", "-q", "main");
    await git(repo, "worktree", "add", externalCheckout, "parent");
    await exec("bash", [createWorktree, "Checkout fix", externalCheckout], { env: helperEnv });
    await writeFile(join(checkoutRoot, "tracked.txt"), "new\n");
    await git(checkoutRoot, "commit", "-qam", "child");
    await writeFile(join(checkoutRoot, "untracked.txt"), "only counted as a file\n");
    await exec("bash", [createWorktree, "Checkout fix", repo], { env: helperEnv });

    const checkout = await repoState.discover(checkoutRoot);
    assert.equal(checkout.base, base);
    assert.equal(checkout.defaultTopic, "Checkout fix");
    assert.equal(await repoState.diffStats(checkout), "+1 −1 ?1");
    assert.deepEqual(hunkArgs(checkout), ["diff", "--watch", "--no-exclude-untracked", base]);

    const gitDir = await git(checkoutRoot, "rev-parse", "--absolute-git-dir");
    const topicFile = join(gitDir, "pi-session-topic");
    assert.equal(await readFile(topicFile, "utf8"), `${base}\nCheckout fix\n`);
    await rm(topicFile);
    const existing = await repoState.discover(checkoutRoot);
    assert.equal(existing.base, undefined);
    assert.equal(await repoState.diffStats(existing), "+0 −0 ?1");
    assert.equal(hunkArgs(existing).at(-1), "HEAD");
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
});
