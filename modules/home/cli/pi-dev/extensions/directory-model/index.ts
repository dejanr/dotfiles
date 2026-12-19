import type { ExtensionAPI, ExtensionContext, ModelSelectEvent } from "@earendil-works/pi-coding-agent";

import { modelFilePath, readModelFile, toDirectoryModel, writeModelFile } from "./model-file.js";

const notify = (ctx: ExtensionContext, message: string): void => {
	if (ctx.hasUI) {
		ctx.ui.notify(message, "warning");
	}
};

const applySavedModel = async (pi: ExtensionAPI, ctx: ExtensionContext): Promise<void> => {
	const saved = readModelFile(ctx.cwd);

	if (!saved) {
		return;
	}

	const model = ctx.modelRegistry.find(saved.provider, saved.model);

	if (!model) {
		notify(ctx, `directory-model: model "${saved.provider}/${saved.model}" not found in ${ctx.cwd}`);
		return;
	}

	if (ctx.model?.provider === model.provider && ctx.model?.id === model.id) {
		return;
	}

	const switched = await pi.setModel(model);

	if (!switched) {
		notify(ctx, `directory-model: cannot use "${saved.provider}/${saved.model}" without authentication`);
	}
};

const persistSelectedModel = (ctx: ExtensionContext, selected: ModelSelectEvent["model"]): void => {
	const model = toDirectoryModel({ provider: selected.provider, model: selected.id });

	if (!model) {
		return;
	}

	try {
		writeModelFile(ctx.cwd, model);
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		notify(ctx, `directory-model: failed to write ${modelFilePath(ctx.cwd)}: ${reason}`);
	}
};

export default function directoryModel(pi: ExtensionAPI) {
	pi.on("session_start", async (_event, ctx) => {
		await applySavedModel(pi, ctx);
	});

	pi.on("model_select", (event, ctx) => {
		if (event.source === "restore") {
			return;
		}

		persistSelectedModel(ctx, event.model);
	});
}
