import { describe, expect, test } from "vitest";
import { EXTRA_MODELS, withExtraModels } from "./extra-models.js";
import { estimateModelCost, FALLBACK_MODELS, modelConfig, processModels } from "./index.js";
import type { CursorModel } from "./proxy.js";

const discovered: CursorModel = {
  id: "grok-4.7-high",
  name: "Grok 4.7 (discovered)",
  reasoning: true,
  contextWindow: 512_000,
  maxTokens: 128_000,
};

describe("withExtraModels", () => {
  test("adds every Grok 4.7 effort level", () => {
    expect(withExtraModels([]).map(({ id }) => id)).toEqual([
      "grok-4.7-low",
      "grok-4.7-medium",
      "grok-4.7-high",
      "grok-4.7-xhigh",
    ]);
  });

  test("keeps discovered models first and unchanged", () => {
    const models = withExtraModels(FALLBACK_MODELS);

    expect(models.slice(0, FALLBACK_MODELS.length)).toEqual(FALLBACK_MODELS);
    expect(models).toHaveLength(FALLBACK_MODELS.length + EXTRA_MODELS.length);
  });

  test("prefers Cursor's own definition once discovery advertises a model", () => {
    const models = withExtraModels([discovered]);

    expect(models.filter(({ id }) => id === discovered.id)).toEqual([discovered]);
    expect(models).toHaveLength(EXTRA_MODELS.length);
  });

  test("is idempotent across re-registration", () => {
    const once = withExtraModels(FALLBACK_MODELS);

    expect(withExtraModels(once)).toEqual(once);
  });
});

describe("Grok 4.7 in the model picker", () => {
  const configs = processModels(withExtraModels(FALLBACK_MODELS)).map(modelConfig);
  const grok = configs.filter(({ id }) => id.startsWith("grok-4.7"));

  test("collapses effort variants into one reasoning model", () => {
    expect(grok).toHaveLength(1);
    expect(grok[0]).toMatchObject({ id: "grok-4.7", name: "Grok 4.7", reasoning: true, contextWindow: 256_000 });
  });

  test("uses the Grok 4.7 price card rather than a family fallback", () => {
    expect(estimateModelCost("grok-4.7-high")).toEqual({ input: 2, output: 6, cacheRead: 0.5, cacheWrite: 0 });
    expect(grok[0]?.cost).toEqual(estimateModelCost("grok-4.7"));
  });
});
