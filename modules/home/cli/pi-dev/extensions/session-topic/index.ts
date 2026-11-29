import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { hunkArgs, oneLine, worktrees } from "./worktree.js";

const entryType = "session-topic";
const diffStatus = "session-topic-diff";
const mutatingTools = new Set(["write", "edit", "bash"]);

function sessionOverride(ctx: ExtensionContext) {
  const branch = ctx.sessionManager.getBranch();
  for (let index = branch.length - 1; index >= 0; index--) {
    const entry = branch[index];
    if (entry.type === "custom" && entry.customType === entryType) {
      return typeof entry.data === "string" ? oneLine(entry.data) || undefined : undefined;
    }
  }
  return undefined;
}

function refreshLoop(refresh: () => Promise<void>) {
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let queued = false;
  let stopped = false;

  async function run() {
    try {
      await refresh();
    } catch {
      return;
    } finally {
      running = undefined;
      if (queued) {
        queued = false;
        schedule();
      }
    }
  }

  function schedule() {
    if (stopped || scheduled) return;
    if (running) {
      queued = true;
      return;
    }
    scheduled = setTimeout(() => {
      scheduled = undefined;
      running = run();
    }, 200);
  }

  const poll = setInterval(schedule, 5000);
  return {
    schedule,
    async stop() {
      stopped = true;
      clearTimeout(scheduled);
      clearInterval(poll);
      await running;
    },
  };
}

export default function sessionTopic(pi: ExtensionAPI) {
  const git = worktrees(pi.exec);
  const paneId = process.env.TMUX_PANE;
  const pane = process.env.TMUX && paneId && /^%\d+$/.test(paneId) ? paneId : undefined;
  let session: Awaited<ReturnType<typeof startSession>> | undefined;

  async function setTmuxTopic(title?: string) {
    if (!pane) return;
    const args = title === undefined
      ? ["set-option", "-pqu", "-t", pane, "@pi_topic"]
      : ["set-option", "-pt", pane, "@pi_topic", title.replace(/;$/, "\\;")];
    await pi.exec("tmux", args, { timeout: 1000 }).catch(() => undefined);
  }

  async function startSession(ctx: ExtensionContext) {
    const checkout = await git.discover(ctx.cwd).catch(() => undefined);
    let branch = checkout ? await git.branch(checkout.path).catch(() => "") : "";
    let stats = "";
    let override = sessionOverride(ctx);
    let displayedTitle: string | undefined;

    function topic() {
      if (override) return { title: override, source: "session override" };
      if (checkout?.defaultTopic) return { title: checkout.defaultTopic, source: "worktree default" };
      const name = oneLine(ctx.sessionManager.getSessionName() ?? "");
      if (name) return { title: name, source: "session name" };
      return { title: checkout?.name ? oneLine(checkout.name) : "No topic", source: "fallback" };
    }

    async function updateTopic() {
      const { title } = topic();
      if (title === displayedTitle) return;
      displayedTitle = title;
      ctx.ui.setStatus(entryType, title);
      await setTmuxTopic(title);
    }

    await updateTopic();
    const refresh = checkout && refreshLoop(async () => {
      const [currentBranch, currentStats] = await Promise.all([git.branch(checkout.path), git.diffStats(checkout)]);
      branch = currentBranch;
      if (currentStats === stats) return;
      stats = currentStats;
      ctx.ui.setStatus(diffStatus, `Δ /diff ${stats}`);
    });
    if (checkout) {
      ctx.ui.setStatus(diffStatus, "Δ /diff");
      refresh?.schedule();
    }

    return {
      checkout,
      updateTopic,
      schedule: () => refresh?.schedule(),
      describe() {
        const { title, source } = topic();
        return [
          `Topic: ${title} (${source})`,
          `Folder: ${oneLine(checkout?.path ?? ctx.cwd)}`,
          branch ? `Branch: ${oneLine(branch)}` : "",
          checkout ? `Diff: ${checkout.base ? `since ${checkout.base.slice(0, 12)}` : "uncommitted changes"}${stats ? ` (${stats})` : ""}` : "",
        ].filter(Boolean).join("\n");
      },
      async setTopic(title: string | undefined) {
        if (title === override) return;
        pi.appendEntry(entryType, title ?? null);
        override = title;
        await updateTopic();
      },
      restoreTopic() {
        override = sessionOverride(ctx);
        return updateTopic();
      },
      async stop() {
        await refresh?.stop();
        ctx.ui.setStatus(entryType, undefined);
        ctx.ui.setStatus(diffStatus, undefined);
        await setTmuxTopic();
      },
    };
  }

  async function openDiff(ctx: ExtensionContext) {
    if (ctx.mode !== "tui") return;
    const checkout = session?.checkout;
    if (!checkout) {
      ctx.ui.notify("No Git checkout to review.", "warning");
      return;
    }
    const args = hunkArgs(checkout);
    if (!pane) {
      const path = checkout.path.replaceAll("'", "'\\''");
      ctx.ui.notify(`Open from a shell: cd -- '${path}' && hunk ${args.join(" ")}`, "info");
      return;
    }
    const options = { cwd: checkout.path, timeout: 2500 };
    try {
      const origin = await pi.exec("tmux", ["display-message", "-pt", pane, "#{session_id}"], options);
      const target = origin.stdout.trim();
      if (origin.code !== 0 || !/^\$\d+$/.test(target)) throw new Error("Could not find the Pi tmux session.");
      const hunk = await pi.exec("hunk", ["--version"], options).catch(() => undefined);
      if (hunk?.code !== 0) throw new Error("Hunk is not available on PATH.");
      const pathEnv = process.env.PATH ? ["-e", `PATH=${process.env.PATH}`.replace(/;$/, "\\;")] : [];
      const result = await pi.exec("tmux", [
        "new-window", "-t", `${target}:`, "-c", "#{client_cwd}", "-n", "diff", ...pathEnv,
        "--", "hunk", ...args,
      ], options);
      if (result.code !== 0) throw new Error(result.stderr.trim() || "Could not open the Hunk window.");
    } catch (error) {
      ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
    }
  }

  pi.on("session_start", async (_event, ctx) => {
    if (ctx.mode === "tui") session = await startSession(ctx);
  });
  pi.on("session_tree", () => session?.restoreTopic());
  pi.on("session_info_changed", () => session?.updateTopic());
  pi.on("tool_execution_end", (event) => {
    if (mutatingTools.has(event.toolName)) session?.schedule();
  });
  pi.on("agent_settled", () => session?.schedule());
  pi.on("session_shutdown", async () => {
    const active = session;
    session = undefined;
    await active?.stop();
  });

  pi.registerCommand("topic", {
    description: "Show the topic, set a title, or use --reset to inherit the worktree topic",
    handler: async (args, ctx) => {
      if (!session) return;
      const title = oneLine(args);
      if (!title) ctx.ui.notify(session.describe(), "info");
      else await session.setTopic(title === "--reset" ? undefined : title);
    },
  });

  pi.registerCommand("diff", {
    description: "Open the live Hunk review for this checkout",
    handler: (_args, ctx) => openDiff(ctx),
  });
  pi.registerShortcut("ctrl+alt+d", {
    description: "Open the live Hunk review for this checkout",
    handler: openDiff,
  });

  pi.registerTool({
    name: "set_topic",
    label: "Set Topic",
    description: "Set the session's topic when the user starts a new issue or feature, not for references, side questions, or progress updates.",
    defaultActive: false,
    parameters: Type.Object({
      title: Type.String({ minLength: 1, maxLength: 100, description: "Short title without the issue reference." }),
      issue: Type.Optional(Type.String({ maxLength: 32, description: "Issue reference, if known." })),
    }),
    async execute(_toolCallId, params) {
      if (!session) throw new Error("set_topic requires an interactive Pi session.");
      const title = oneLine(params.title);
      if (!title) throw new Error("A non-empty topic title is required.");
      await session.setTopic([oneLine(params.issue ?? ""), title].filter(Boolean).join(" · "));
      return { content: [{ type: "text", text: "Topic set." }], details: undefined };
    },
  });
}
