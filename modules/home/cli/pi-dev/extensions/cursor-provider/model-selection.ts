import { parseModelId, type ParsedModelId } from "./model-ids.js";
import type { CursorModel } from "./proxy.js";

type Selection = {
  /** Matches a model base, i.e. the id without effort, thinking or fast suffixes. */
  family: RegExp;
  /** Effort suffixes to keep; all when omitted. */
  efforts?: readonly string[];
};

/**
 * The models offered in Pi. When several bases match one family, only the
 * newest version is kept, so new releases replace old ones without an edit.
 * Fast and separate thinking variants are hidden.
 */
export const SELECTED_MODELS: readonly Selection[] = [
  { family: /^claude-opus-5-5$/, efforts: ["medium", "high"] },
  { family: /^claude-fable-\d+(-\d+)?$/ },
  { family: /^grok-4\.7$/ },
  { family: /^cursor-grok-4\.5$/ },
  { family: /^gpt-\d+(\.\d+)?-sol$/ },
  { family: /^gpt-\d+(\.\d+)?-astra$/ },
  // The only Gemini 4 tiers Cursor offers with extra high effort.
  { family: /^gemini-4-hydrogen$/ },
  { family: /^gemini-4-neon$/ },
];

function versionOf(base: string): number[] {
  return (base.match(/\d+/g) ?? []).map(Number);
}

function isNewer(candidate: string, current: string): boolean {
  const a = versionOf(candidate);
  const b = versionOf(current);

  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? -1) - (b[index] ?? -1);

    if (difference !== 0) {
      return difference > 0;
    }
  }

  return false;
}

function newestBase(parsed: readonly ParsedModelId[], family: RegExp): string | undefined {
  let newest: string | undefined;

  for (const { base } of parsed) {
    if (family.test(base) && (newest === undefined || isNewer(base, newest))) {
      newest = base;
    }
  }

  return newest;
}

export function selectModels<T extends Pick<CursorModel, "id">>(models: readonly T[]): T[] {
  const parsed = models.map((model) => parseModelId(model.id));
  const plain = parsed.filter(({ fast, thinking }) => !fast && !thinking);
  const chosen = SELECTED_MODELS.flatMap(({ family, efforts }) => {
    const base = newestBase(plain, family);

    return base === undefined ? [] : [{ base, efforts }];
  });

  return models.filter((_model, index) => {
    const model = parsed[index];

    return model !== undefined
      && !model.fast
      && !model.thinking
      && chosen.some(({ base, efforts }) => base === model.base && (!efforts || efforts.includes(model.effort)));
  });
}
