import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { modelFilePath, parseModelFile, readModelFile, toDirectoryModel, writeModelFile } from "./model-file.ts";

test("parses a valid model file", () => {
	const parsed = parseModelFile('{"provider":"cursor","model":"claude-opus-5-5"}');

	assert.deepEqual(parsed, { provider: "cursor", model: "claude-opus-5-5" });
});

test("rejects malformed model files", () => {
	assert.equal(parseModelFile("not json"), undefined);
	assert.equal(parseModelFile("null"), undefined);
	assert.equal(parseModelFile('{"provider":"cursor"}'), undefined);
	assert.equal(parseModelFile('{"provider":"","model":"claude-opus-5-5"}'), undefined);
	assert.equal(parseModelFile('{"provider":"cursor","model":42}'), undefined);
});

test("builds a directory model from plain strings and rejects empty ids", () => {
	assert.deepEqual(toDirectoryModel({ provider: "cursor", model: "claude-opus-5-5" }), {
		provider: "cursor",
		model: "claude-opus-5-5",
	});
	assert.equal(toDirectoryModel({ provider: "", model: "claude-opus-5-5" }), undefined);
	assert.equal(toDirectoryModel({ provider: "cursor", model: "" }), undefined);
});

test("writes and reads .pi/model.json in the working directory", async () => {
	const cwd = await mkdtemp(join(tmpdir(), "directory-model-"));

	try {
		const model = toDirectoryModel({ provider: "cursor", model: "claude-opus-5-5" });

		assert.ok(model);
		assert.equal(readModelFile(cwd), undefined);

		writeModelFile(cwd, model);

		assert.deepEqual(readModelFile(cwd), { provider: "cursor", model: "claude-opus-5-5" });
		assert.equal(
			await readFile(modelFilePath(cwd), "utf8"),
			'{\n  "provider": "cursor",\n  "model": "claude-opus-5-5"\n}\n',
		);
	} finally {
		await rm(cwd, { recursive: true, force: true });
	}
});

test("skips rewriting an unchanged model file", async () => {
	const cwd = await mkdtemp(join(tmpdir(), "directory-model-"));

	try {
		const model = toDirectoryModel({ provider: "cursor", model: "claude-opus-5-5" });

		assert.ok(model);

		writeModelFile(cwd, model);

		const path = modelFilePath(cwd);
		const before = await readFile(path, "utf8");

		writeModelFile(cwd, model);

		assert.equal(await readFile(path, "utf8"), before);
	} finally {
		await rm(cwd, { recursive: true, force: true });
	}
});
