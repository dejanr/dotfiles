import { describe, expect, test } from "vitest";
import { resolveBridgePath, resolveCursorApiUrl, resolveCursorClientVersion } from "./proxy.js";

describe("resolveCursorClientVersion", () => {
  test("identifies as a current Cursor CLI by default", () => {
    expect(resolveCursorClientVersion({})).toBe("cli-2026.12.10-bbb5732");
  });

  test("accepts a trimmed override", () => {
    expect(resolveCursorClientVersion({ PI_CURSOR_CLIENT_VERSION: " cli-2099.01.01-test " })).toBe("cli-2099.01.01-test");
  });

  test("ignores a blank override", () => {
    expect(resolveCursorClientVersion({ PI_CURSOR_CLIENT_VERSION: "  " })).toBe("cli-2026.12.10-bbb5732");
  });
});

describe("resolveBridgePath", () => {
  test("finds the bridge beside the source module", () => {
    expect(resolveBridgePath("/pkg", (path) => path === "/pkg/h2-bridge.mjs")).toBe("/pkg/h2-bridge.mjs");
  });

  test("finds the bridge at the package root from the bundle in dist/", () => {
    expect(resolveBridgePath("/pkg/dist", (path) => path === "/pkg/h2-bridge.mjs")).toBe("/pkg/h2-bridge.mjs");
  });

  test("fails loudly when the bridge was not installed", () => {
    expect(() => resolveBridgePath("/pkg/dist", () => false)).toThrow("Cursor bridge not found");
  });
});

describe("resolveCursorApiUrl", () => {
  test.each([
    [{}, "https://api2.cursor.sh"],
    [{ PI_CURSOR_API_URL: "  " }, "https://api2.cursor.sh"],
    [{ PI_CURSOR_API_URL: "http://127.0.0.1:4100" }, "http://127.0.0.1:4100"],
    [{ PI_CURSOR_API_URL: " https://cursor.example/ignored/path?q=1 " }, "https://cursor.example"],
  ])("resolves %j to %s", (env, expected) => {
    expect(resolveCursorApiUrl(env)).toBe(expected);
  });

  test.each(["api2.cursor.sh", "ftp://cursor.example", "not a url"])("rejects %s", (configured) => {
    expect(() => resolveCursorApiUrl({ PI_CURSOR_API_URL: configured })).toThrow("PI_CURSOR_API_URL must be an http(s) URL");
  });
});
