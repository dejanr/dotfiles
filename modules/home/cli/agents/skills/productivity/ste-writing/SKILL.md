---
name: ste-writing
description: Write or rewrite technical prose in ASD-STE100 Simplified Technical English (STE). Use for plain, direct documentation, PR descriptions, release notes, commit messages, comments, and error messages, or when asked to remove AI slop. Two modes - strict (procedures, safety, error messages) and STE-flavored (general prose).
---

# ste-writing

Use these rules for technical prose, not code or writing that needs a distinct voice.

## Modes

- **STE-flavored** (default): Use the rules below with natural vocabulary for READMEs, PR descriptions, and other general prose.
- **Strict**: Use controlled vocabulary for procedures, runbooks, safety text, and error messages. If the task requires formal ASD-STE100 compliance, check the official standard rather than relying on this skill or the linter.

Choose the mode by passage. A README can have a STE-flavored overview and strict setup steps.

## Preserve meaning and terminology

On rewrites, keep the facts, conditions, step order, and level of certainty. Keep commands, code, identifiers, paths, exact UI labels, quoted output, and approved safety wording unchanged.

Use the document's declared terms and the project's existing glossary or style guide. If the project already uses a STE dictionary, follow it. Keep precise technical nouns and verbs, such as `pull request` and `serialize`, when a simpler word would change the meaning. Use one name for each concept.

## Rules

WORDS

- Use the short common word: start (not begin/commence/initiate), use (not utilize/leverage), help (not facilitate), make sure (not ensure), before (not prior to), after (not subsequent to), about (not regarding/concerning), get (not obtain/acquire), show (not demonstrate), also (not additionally/furthermore/moreover).
- Use words in a consistent sense. In strict mode, prefer the approved meaning and part of speech for a general word.
- Break up noun phrases longer than three words where practical: "cache server settings file" becomes "settings file for the cache server". Keep official terms intact.
- No marketing adjectives: seamless, robust, powerful, cutting-edge, effortless, world-class, next-generation, revolutionary.
- American spelling.

VERBS

- In descriptions, name the actor and use an active verb: "The parser reads the file." Use passive voice if the actor is unknown.
- Use a direct verb: "Analyze the log" instead of "Perform an analysis of the log". Prefer literal verbs to idioms such as "spin up".
- Use simple tenses when they preserve the timing and certainty. Cut empty lead-ins such as "It is important to note that".

SENTENCES

- Give one instruction or idea per sentence. Use at most 20 words for an instruction and 25 for a description.
- No contractions. Use articles: a, an, the, this, these.

PUNCTUATION

- No semicolons. Write two sentences.
- Use a period, comma, or colon instead of an em dash or en dash. This is a local style rule.

STRUCTURE

- Keep each paragraph to one topic and at most six sentences.
- Use numbered steps, with one action per step. Give the command in the imperative. Put any prerequisite condition before the command.
- Place warnings and cautions before the step they apply to. When you write one, give the precaution and explain the risk using confirmed facts.

Before returning the text, review it against these rules. On a rewrite, compare it with the original for changes in meaning and terminology. If the user asks for prose to paste, return only the requested text.

## The linter

Resolve `scripts/ste-lint.py` relative to this skill's directory. The score counts heuristic flags per 100 words.

Lint a file:

```
python3 ~/.agents/skills/productivity/ste-writing/scripts/ste-lint.py your-draft.md
```

Lint from a pipe:

```
python3 ~/.agents/skills/productivity/ste-writing/scripts/ste-lint.py < draft.md
```

Piped input prints full JSON: per-check counts, per-100-word rates, the longest sentence, and sample hits. File arguments print one summary line per file and accept globs.

When a draft exists, lint before and after the rewrite to compare scores. Review the hits before you make a change. The linter flags all sentences over 20 words and counts dashes separately from the score. It cannot verify approved vocabulary, detect changes in meaning, or establish ASD-STE100 compliance.

## References

- [ASD-STE100 Issue 9](https://asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf) - official writing rules and dictionary. Consult it for formal compliance.
- `references/before-after-samples.md` - real baseline output next to STE output.
- `references/experiment-results.md` - the cross-model test, 6 tasks x 4 conditions.
