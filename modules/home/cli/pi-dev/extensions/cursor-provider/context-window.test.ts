import { beforeEach, describe, expect, test } from "vitest";
import {
  advertisedContextWindow,
  contextWindowFor,
  registeredContextWindow,
  setContextWindows,
} from "./context-window.js";

describe("advertisedContextWindow", () => {
  test.each([
    ["Claude Opus 5.5 1M High", 1_000_000],
    ["Claude Fable 5.2 1M Medium (NO ZDR)", 1_000_000],
    ["GPT-5.6 Sol 1M", 1_000_000],
    ["Some Model 400K", 400_000],
    ["Muse Spark 1.3 1M Minimal", 1_000_000],
  ])("reads the size in %s", (name, expected) => {
    expect(advertisedContextWindow(name)).toBe(expected);
  });

  test.each(["Claude Opus 4.5", "Kimi K2.7 Code", "GPT-5.4 Mini", "Gemini 3.8 Flash High"])(
    "finds no size in %s",
    (name) => {
      expect(advertisedContextWindow(name)).toBeUndefined();
    },
  );
});

describe("contextWindowFor", () => {
  test("prefers the advertised size over the family default", () => {
    expect(contextWindowFor({ id: "claude-opus-5-5-high", name: "Claude Opus 5.5 1M High" })).toBe(1_000_000);
  });

  test("falls back to the family default without a size", () => {
    expect(contextWindowFor({ id: "claude-4.5-opus-high", name: "Claude Opus 4.5" })).toBe(200_000);
    expect(contextWindowFor({ id: "grok-4.7-low", name: "Grok 4.7 Low" })).toBe(256_000);
    expect(contextWindowFor({ id: "gpt-6.2-sol-high", name: "GPT-6.2 Sol High" })).toBe(272_000);
    expect(contextWindowFor({ id: "gpt-6.3-astra-max", name: "GPT-6.3 Astra Max" })).toBe(272_000);
  });
});

describe("registeredContextWindow", () => {
  beforeEach(() => {
    setContextWindows([]);
  });

  test("returns what was registered for an exact Cursor variant", () => {
    setContextWindows([{ id: "claude-opus-5-5-medium", name: "Claude Opus 5.5 1M" }]);

    expect(registeredContextWindow("claude-opus-5-5-medium")).toBe(1_000_000);
  });

  test("falls back to the family default for unregistered ids", () => {
    expect(registeredContextWindow("claude-opus-5-5-medium")).toBe(200_000);
  });
});
