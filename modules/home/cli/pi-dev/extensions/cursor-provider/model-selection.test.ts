import { describe, expect, test } from "vitest";
import { selectModels } from "./model-selection.js";

function ids(...values: string[]): { id: string }[] {
  return values.map((id) => ({ id }));
}

function selected(...values: string[]): string[] {
  return selectModels(ids(...values)).map(({ id }) => id);
}

describe("selectModels", () => {
  test("keeps only medium and high Opus 5.5", () => {
    expect(selected("claude-opus-5-5-low", "claude-opus-5-5-medium", "claude-opus-5-5-high", "claude-opus-5-5-xhigh"))
      .toEqual(["claude-opus-5-5-medium", "claude-opus-5-5-high"]);
  });

  test("keeps the newest Fable without fast or thinking variants", () => {
    expect(selected(
      "claude-fable-5-high",
      "claude-fable-5-1-thinking-high",
      "claude-fable-5-2-low",
      "claude-fable-5-2-high",
      "claude-fable-5-2-high-fast",
      "claude-fable-5-1-high",
    )).toEqual(["claude-fable-5-2-low", "claude-fable-5-2-high"]);
  });

  test("treats a minor release as newer than its major", () => {
    expect(selected("claude-fable-5-2-high", "claude-fable-6-high")).toEqual(["claude-fable-6-high"]);
  });

  test("keeps both Grok families and every effort", () => {
    expect(selected("grok-4.7-low", "grok-4.7-xhigh", "cursor-grok-4.5-medium", "cursor-grok-4.6-high"))
      .toEqual(["grok-4.7-low", "grok-4.7-xhigh", "cursor-grok-4.5-medium"]);
  });

  test("keeps the newest Sol and Astra without fast variants", () => {
    expect(selected(
      "gpt-5.6-sol-high",
      "gpt-6.1-sol-high",
      "gpt-6.2-sol-none",
      "gpt-6.2-sol-max",
      "gpt-6.2-sol-high-fast",
      "gpt-6.2-astra-high",
      "gpt-6.3-astra-high",
      "gpt-6-luna-high",
    )).toEqual(["gpt-6.2-sol-none", "gpt-6.2-sol-max", "gpt-6.3-astra-high"]);
  });

  test("keeps Gemini Hydrogen and Neon only", () => {
    expect(selected("gemini-4-hydrogen-xhigh", "gemini-4-neon-low", "gemini-4-argon-high", "gemini-helium-high", "gemini-3.1-pro"))
      .toEqual(["gemini-4-hydrogen-xhigh", "gemini-4-neon-low"]);
  });

  test("hides everything else Cursor advertises", () => {
    expect(selected("claude-sonnet-5-5-high", "deepseek-v41-flash-1017-high", "composer-2.5", "default", "claude-opus-5-medium")).toEqual([]);
  });
});
