import type { CursorModel } from "./proxy.js";

const GROK_47_EFFORTS = ["low", "medium", "high", "xhigh"] as const;

// Cursor serves these before GetUsableModels advertises them.
export const EXTRA_MODELS: readonly CursorModel[] = GROK_47_EFFORTS.map((effort) => ({
  id: `grok-4.7-${effort}`,
  name: "Grok 4.7",
  reasoning: true,
  contextWindow: 256_000,
  maxTokens: 64_000,
}));

export function withExtraModels(models: readonly CursorModel[]): CursorModel[] {
  const discovered = new Set(models.map(({ id }) => id));
  const missing = EXTRA_MODELS.filter(({ id }) => !discovered.has(id));

  return [...models, ...missing];
}
