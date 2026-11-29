import { basename } from "node:path";

import type { AssistantMessage } from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI, SessionMessageEntry, Theme } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const topicStatus = "session-topic";
const diffStatus = "session-topic-diff";
const direnvStatus = "direnv";
const usageStatus = "@hk_net/pi-usage-bars";
const diffCountWidth = 5;

function formatDiff(status: string, theme: Theme) {
	if (!status) return "";
	const label = status.replace(/^Δ /, "");
	const counts = /^\/diff (\+\d+) (−\d+) (\?\d+)$/.exec(label);
	if (!counts) return (label === "/diff stats unavailable" ? "/diff unavailable" : label).padEnd(3 * diffCountWidth + 2);
	const [, added, removed, untracked] = counts;
	return [
		theme.fg("success", added.padStart(diffCountWidth)),
		theme.fg("error", removed.padStart(diffCountWidth)),
		theme.fg("warning", untracked.padStart(diffCountWidth)),
	].join(" ");
}

export default function (pi: ExtensionAPI) {
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		ctx.ui.setFooter((tui, theme, footerData) => {
			const unsub = footerData.onBranchChange(() => tui.requestRender());

			return {
				dispose: unsub,
				invalidate() {},
				render(width: number): string[] {
					const separator = theme.fg("dim", " │ ");
					const join = (...parts: string[]) => parts.filter(Boolean).join(separator);
					const statuses = footerData.getExtensionStatuses();
					const title = statuses.get(topicStatus) ?? "";
					const topic = title ? theme.bold(theme.fg("accent", title)) : "";
					const diff = formatDiff(statuses.get(diffStatus) ?? "", theme);
					const direnv = statuses.get(direnvStatus)?.trim() ?? "";
					const gitBranch = footerData.getGitBranch();
					const branch = gitBranch ? theme.fg("accent", gitBranch) : "";
					const cwd = ctx.cwd;
					const home = process.env.HOME;
					const shortCwd = home && (cwd === home || cwd.startsWith(`${home}/`)) ? `~${cwd.slice(home.length)}` : cwd;
					const path = theme.fg("muted", shortCwd);
					const left = join(path, branch, direnv, diff, topic);
					const leftWidth = visibleWidth(left);
					if (leftWidth > width) {
						const abbreviated = `…/${basename(cwd)}`;
						const compactPath = visibleWidth(abbreviated) < visibleWidth(path) ? theme.fg("muted", abbreviated) : path;
						const gap = visibleWidth(separator);
						const topicReserve = Math.min(visibleWidth(topic), 16, Math.max(0, Math.floor((width - gap) / 2)));
						const prefixWidth = width - (topicReserve ? gap + topicReserve : 0);
						const prefix = [
							join(path, branch, direnv, diff),
							join(compactPath, branch, direnv, diff),
							join(compactPath, branch, diff),
							join(compactPath, diff),
						].find((candidate) => visibleWidth(candidate) <= prefixWidth) ?? truncateToWidth(compactPath, prefixWidth, "…");
						const topicWidth = Math.max(0, width - visibleWidth(prefix) - (prefix ? gap : 0));
						return [join(prefix, truncateToWidth(topic, topicWidth, "…"))];
					}

					const messages = ctx.sessionManager
						.getBranch()
						.filter((entry): entry is SessionMessageEntry => entry.type === "message")
						.map((entry) => entry.message)
						.filter(
							(message): message is AssistantMessage =>
								message.role === "assistant" && message.stopReason !== "aborted",
						);

					const lastMessage = messages[messages.length - 1];

					const contextTokens = lastMessage
						? lastMessage.usage.input +
							lastMessage.usage.output +
							lastMessage.usage.cacheRead +
							lastMessage.usage.cacheWrite
						: 0;

					const contextWindow = ctx.model?.contextWindow || 0;

					const fmt = (value: number) => {
						if (value < 1000) return value.toString();
						if (value < 10000) return `${(value / 1000).toFixed(1)}k`;
						if (value < 1000000) return `${Math.round(value / 1000)}k`;
						return `${(value / 1000000).toFixed(1)}M`;
					};

					const modelId = ctx.model?.id || "no-model";

					const percentValue = contextWindow > 0 ? (contextTokens / contextWindow) * 100 : 0;
					let contextColor: "success" | "warning" | "error";
					if (percentValue > 90) {
						contextColor = "error";
					} else if (percentValue > 70) {
						contextColor = "warning";
					} else {
						contextColor = "success";
					}

					const contextDisplay = `${theme.fg(contextColor, fmt(contextTokens))}${theme.fg("dim", "/")}${theme.fg("accent", fmt(contextWindow))}`;
					const model = join(contextDisplay, theme.fg("toolTitle", modelId));
					const usage = statuses.get(usageStatus) ?? "";
					const otherStatuses = [...statuses]
						.filter(([key, value]) => key !== topicStatus && key !== diffStatus && key !== direnvStatus && key !== usageStatus && value.trim())
						.map(([, value]) => value);
					const right = [join(...otherStatuses, model, usage), join(model, usage), usage, model]
						.find((candidate) => candidate && leftWidth + 2 + visibleWidth(candidate) <= width);
					return right ? [`${left}${" ".repeat(width - leftWidth - visibleWidth(right))}${right}`] : [left];
				},
			};
		});
	});
}
