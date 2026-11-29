import { readFile, realpath } from "node:fs/promises";
import { basename, join } from "node:path";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface Checkout {
  path: string;
  name: string;
  defaultTopic: string | undefined;
  base: string | undefined;
}

export function oneLine(value: string) {
  return value.replace(/[\s\p{Cc}]+/gu, " ").trim();
}

export function summarizeDiff(numstat: string, untracked: string) {
  let added = 0;
  let removed = 0;
  for (const [, additions, deletions] of numstat.matchAll(/^(\d+)\t(\d+)\t/gm)) {
    added += Number(additions);
    removed += Number(deletions);
  }
  return `+${added} −${removed} ?${untracked.split("\0").length - 1}`;
}

export function worktrees(exec: ExtensionAPI["exec"]) {
  function git(cwd: string, ...args: string[]) {
    return exec("git", ["--no-optional-locks", ...args], { cwd, timeout: 3000 });
  }

  async function read(cwd: string, ...args: string[]) {
    const result = await git(cwd, ...args);
    return result.code === 0 ? result.stdout.replace(/\n$/, "") : "";
  }

  async function discover(cwd: string): Promise<Checkout | undefined> {
    const root = await read(cwd, "rev-parse", "--show-toplevel");
    if (!root) return undefined;

    const path = await realpath(root);
    const name = basename(path);
    const gitDir = await read(path, "rev-parse", "--absolute-git-dir");
    if (!gitDir) return undefined;

    const [recordedBase, ...title] = (await readFile(join(gitDir, "pi-session-topic"), "utf8").catch(() => "")).split("\n");
    const base = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(recordedBase)
      ? await read(path, "rev-parse", "--verify", "--quiet", `${recordedBase}^{commit}`)
      : "";
    return { path, name, defaultTopic: oneLine(title.join(" ")) || undefined, base: base || undefined };
  }

  async function branch(path: string) {
    const name = await read(path, "symbolic-ref", "--quiet", "--short", "HEAD");
    if (name) return name;
    const head = await read(path, "rev-parse", "--short", "HEAD");
    return head ? `detached @ ${head}` : "";
  }

  async function diffStats({ path, base }: Checkout) {
    const [tracked, untracked] = await Promise.all([
      git(path, "diff", "--numstat", "--no-color", "--no-ext-diff", "--no-textconv", "--find-renames", base ?? "HEAD", "--"),
      git(path, "ls-files", "--others", "--exclude-standard", "-z"),
    ]);
    return tracked.code === 0 && untracked.code === 0
      ? summarizeDiff(tracked.stdout, untracked.stdout)
      : "stats unavailable";
  }

  return { discover, branch, diffStats };
}

export function hunkArgs(checkout: Checkout) {
  return ["diff", "--watch", "--no-exclude-untracked", checkout.base ?? "HEAD"];
}
