import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { Type } from "typebox";
import { Value } from "typebox/value";

export type ProviderId = string & { readonly __brand: "ProviderId" };
export type ModelId = string & { readonly __brand: "ModelId" };

export interface DirectoryModel {
	provider: ProviderId;
	model: ModelId;
}

const directoryModelSchema = Type.Object({
	provider: Type.Unsafe<ProviderId>(Type.String({ minLength: 1 })),
	model: Type.Unsafe<ModelId>(Type.String({ minLength: 1 })),
});

const isProviderId = (value: string): value is ProviderId => value.length > 0;

const isModelId = (value: string): value is ModelId => value.length > 0;

export const modelFilePath = (cwd: string): string => join(cwd, ".pi", "model.json");

export const parseModelFile = (json: string): DirectoryModel | undefined => {
	let input: unknown;

	try {
		input = JSON.parse(json);
	} catch {
		return undefined;
	}

	if (!Value.Check(directoryModelSchema, input)) {
		return undefined;
	}

	return input;
};

const readText = (path: string): string | undefined => {
	try {
		return readFileSync(path, "utf8");
	} catch {
		return undefined;
	}
};

export const readModelFile = (cwd: string): DirectoryModel | undefined => {
	const json = readText(modelFilePath(cwd));

	if (json === undefined) {
		return undefined;
	}

	return parseModelFile(json);
};

export const writeModelFile = (cwd: string, model: DirectoryModel): void => {
	const path = modelFilePath(cwd);
	const next = `${JSON.stringify(model, null, 2)}\n`;

	if (readText(path) === next) {
		return;
	}

	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, next);
};

export const toDirectoryModel = (input: { provider: string; model: string }): DirectoryModel | undefined => {
	const { provider, model } = input;

	if (!isProviderId(provider)) {
		return undefined;
	}

	if (!isModelId(model)) {
		return undefined;
	}

	return { provider, model };
};
