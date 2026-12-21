import type { CursorModel } from "./proxy.js";

type NamedModel = Pick<CursorModel, "id" | "name">;

const ADVERTISED_SIZE = /(?:^|\s)(\d+(?:\.\d+)?)([KM])(?=\s|$)/i;

/**
 * The window Cursor advertises in a display name, e.g. "Claude Opus 5.5 1M High".
 * GetUsableModels has no context field, so the name is Cursor's only statement of it.
 */
export function advertisedContextWindow(name: string): number | undefined {
  const match = ADVERTISED_SIZE.exec(name);
  const amount = match?.[1];
  const unit = match?.[2];

  if (!amount || !unit) {
    return undefined;
  }

  return Math.round(Number(amount) * (unit.toUpperCase() === "M" ? 1_000_000 : 1_000));
}

/**
 * Fallback for names without a size, by model family.
 *
 * Sources:
 *  - Claude: 200k unless Cursor names a 1M variant.
 *  - Gemini: ai.google.dev/gemini-api/docs — all 2.5 / 3.x models: 1M.
 *  - GPT: GPT-5.x: 400k; GPT-5.5+: 1M; GPT-6.x: 272k; nano/mini variants: 128k.
 *  - Grok 4: docs.x.ai — 256k.
 *  - Kimi K2.x: platform.kimi.ai — 262,144 tokens (256k).
 */
export function inferContextWindow(id: string): number {
  const lower = id.toLowerCase();

  if (lower.includes("-1m")) {
    return 1_048_576;
  }

  if (lower.startsWith("claude-")) {
    return 200_000;
  }

  if (lower.startsWith("gemini-")) {
    return 1_048_576;
  }

  // GPT 5.6 cards advertise 272k in default mode.
  if (/^gpt-[0-9.]*-(nano|mini)/.test(lower)) {
    return 128_000;
  }

  if (/^gpt-5\.6-(sol|terra|luna)(-|$)/.test(lower)) {
    return 272_000;
  }

  if (/^gpt-6(\.\d+)?-/.test(lower)) {
    return 272_000;
  }

  if (lower.startsWith("gpt-5.5")) {
    return 1_048_576;
  }

  if (lower.startsWith("gpt-")) {
    return 400_000;
  }

  if (lower.startsWith("grok-") || lower.startsWith("cursor-grok-")) {
    return 256_000;
  }

  if (lower.startsWith("kimi-")) {
    return 262_144;
  }

  return 200_000;
}

/**
 * Registering more than Cursor serves is safe: once a checkpoint reports Cursor's
 * real limit, the proxy scales usage so Pi compacts in time. Registering less is
 * not: Pi compacts early and shows usage above 100%.
 */
export function contextWindowFor(model: NamedModel): number {
  return advertisedContextWindow(model.name) ?? inferContextWindow(model.id);
}

let registered = new Map<string, number>();

/** Mirrors the windows Pi was given, so usage scaling uses the same numbers. */
export function setContextWindows(models: readonly NamedModel[]): void {
  registered = new Map(models.map((model) => [model.id, contextWindowFor(model)]));
}

export function registeredContextWindow(id: string): number {
  return registered.get(id) ?? inferContextWindow(id);
}
