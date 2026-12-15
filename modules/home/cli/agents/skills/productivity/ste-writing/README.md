# ste-writing

An agent skill that applies ASD-STE100 Simplified Technical English rules to technical prose.

The aerospace industry published a controlled language in 1986 to make maintenance manuals clear to every reader.
The method is a fixed dictionary, one meaning for each word, active voice, and a maximum sentence length.
This skill packages the mechanical part of that standard for an agent to apply.
It also includes a linter, so you can measure the result.

Use it for documentation, READMEs, pull-request text, error messages, release notes, changelogs, and comments.
Do not use it for code, identifiers, or command syntax.
Do not use it for marketing copy or essays.
STE removes voice on purpose.

## Install

Home Manager installs the skill at `~/.agents/skills/productivity/ste-writing`.
After rebuilding, start a new agent session.
The linter needs Python 3.
There are no other dependencies.

## Use

Call the skill by name, or write a request that matches its description:

```
/skill:ste-writing rewrite CONTRIBUTING.md
make this README sound less like AI
remove the slop from this pull-request description
```

## Modes

| Mode         | For                                               | Behavior                                             |
| ------------ | ------------------------------------------------- | ---------------------------------------------------- |
| Strict       | procedures, runbooks, safety text, error messages | controlled vocabulary and short, direct instructions |
| STE-flavored | READMEs, pull-request descriptions, docs          | the same style rules with a wider vocabulary         |

STE-flavored is the default. Choose the mode by passage.
For example, use strict mode for setup steps in a STE-flavored README.
Both modes keep the project's technical terms and protect exact text, such as commands and UI labels.

## The linter

`scripts/ste-lint.py` flags common style problems. It does not check compliance with the standard.
It gives the same result for the same text every time.
The score is violations for each 100 words.
A lower score is cleaner.

```
python3 scripts/ste-lint.py your-draft.md
cat draft.md | python3 scripts/ste-lint.py
```

A file argument prints one summary line for each file.
It also accepts globs.
Piped input prints full JSON:

- the count for each check
- the rate for each 100 words
- the longest sentence
- example matches

To measure a rewrite, do these steps:

1. Lint the draft and record the score.
2. Rewrite the text with the skill.
3. Lint the text again.

The difference between the two scores shows how the rewrite fares against the linter's checks.
Review each hit before you make a change.
For example, the linter flags a 23-word description even though it meets the 25-word limit.
The linter reports dashes separately from the score.

The linter checks these items:

- Structure: sentences over 20 words, and paragraphs over 6 sentences.
- Punctuation: semicolons, em dashes, and en dashes.
- Verbs: passive voice, "-ing" main verbs, nominalizations, and phrasal verbs.
- Words: contractions, banned words, marketing adjectives, and hedges.

## Results

The upstream experiment ran 6 writing tasks in 4 conditions.
The unit is violations for each 100 words.

| Condition         | Claude Sonnet | gpt-5.5     |
| ----------------- | ------------- | ----------- |
| baseline          | 4.36          | 3.54        |
| banned-words list | 4.21 (-3%)    | 2.14 (-40%) |
| Orwell's 6 rules  | 2.48 (-43%)   | 1.69 (-52%) |
| STE skill         | 1.12 (-74%)   | 1.76 (-50%) |

A writing system reduced slop by half or more on each model in the test.
A banned-words list is the least reliable method.
For the full run, read `references/experiment-results.md`.
For real output, read `references/before-after-samples.md`.

## Changes from upstream

This repository packages the upstream skill and linter for Home Manager.
It describes the linter in `SKILL.md`, makes STE-flavored mode the default, and treats em and en dashes as local style issues.
The terminology and procedure guidance draws on [dandye/ste-writing-style](https://github.com/dandye/ste-writing-style/tree/9a855963b6457cb094527c25423d56ef1016855d/skills/ste-writing-style).
The skill uses existing project terminology instead of requiring a new dictionary or vocabulary tool.

## Scope limits

The linter cannot tell if a technical term is correct or if a rewrite changes the meaning.
For formal compliance, use the official ASD-STE100 standard and have the text reviewed.

## Credits

Ege Çelebi ([@woosal1337](https://github.com/woosal1337)) wrote the rules, the linter, and the experiment data.

- Source: [woosal1337/blog, `videos/ep01-the-cure-for-ai-slop`](https://github.com/woosal1337/blog/tree/main/videos/ep01-the-cure-for-ai-slop)
- Video: [The cure for AI slop is a 1986 aircraft manual](https://www.youtube.com/watch?v=uJblcC4lKYw)
- Standard: [ASD-STE100](https://asd-ste100.org), free to download

## License

MIT.
Read `LICENSE`.
This version keeps the upstream copyright and adds a second notice for the changes.
