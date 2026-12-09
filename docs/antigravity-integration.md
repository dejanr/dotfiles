# Antigravity CLI integration

## Status and recommendation

Antigravity CLI is provided by Nixpkgs. The installed `agy` reports 1.5.3. No package overlay is needed.

The initial Home Manager adapter, `modules/home/cli/antigravity.nix`, is implemented alongside `pi-dev.nix` and `grok-build.nix`. It is enabled by the development module, links the common instructions, generates the skills manifest, and applies session settings through a wrapper. No account or active configuration has been changed.

## Compatibility

| Resource | Antigravity CLI | Proposed integration |
| --- | --- | --- |
| Global instructions | `~/.gemini/AGENTS.md` | Link the existing `agents/AGENTS.md` source |
| Project instructions | `AGENTS.md`, `GEMINI.md` | Existing repository files; no conversion |
| Global skills | `~/.gemini/config/skills/`, discovery manifest, legacy Gemini paths | Generate `~/.gemini/config/skills.json` referencing the shared skills |
| Project skills | `.agents/skills/`, discovery manifest | Reuse existing flat workspace skills; register nested ones explicitly |
| MCP | `~/.gemini/config/mcp_config.json`, workspace `.agents/mcp_config.json`, plugins | Render native JSON from common definitions |
| Lifecycle hooks | `~/.gemini/config/hooks.json` | Separate event adapters, with reusable standalone scripts where appropriate |
| Settings | `~/.gemini/antigravity-cli/settings.json`, `--settings` | Keep persistent preferences writable; use session overrides for managed settings |
| Keybindings | `~/.gemini/antigravity-cli/keybindings.json` | Optional harness-specific settings |
| Status line and title | JSON through stdin to custom commands | Small adapter to existing terminal integration |
| Pi extensions and providers | No compatible TypeScript extension interface documented | Keep Pi-specific |

Sources: [customization discovery][discovery], [rules][rules], [skills][skills], [MCP][mcp], [hooks][hooks], [settings][settings], [CLI settings][cli-settings], [status line][status], [title][title], [plugins][plugins].

Antigravity discovers workspace rules and skills from the starting directory and its parents up to the repository root. It does not discover instructions from nested subdirectories merely because the agent opens a file there. Global `AGENTS.md` is always active, with no frontmatter requirement. Local personal skills are not automatically available in remote conversations.

## Sharing the skill tree

Unlike Pi and Grok, the documented personal search paths do not include `~/.agents/skills`. Further, the default scan is only one directory deep. The current shared tree contains 40 skills: 12 directly under `skills/`, 23 in `engineering/`, and 5 in `productivity/`. A single directory link to the default Gemini skills location would therefore be insufficient under the documented discovery rules.

Use a personal discovery manifest with entries for the root and each category directory. For example, on the current host:

```json
{
  "entries": [
    { "path": "/home/dejanr/.agents/skills" },
    { "path": "/home/dejanr/.agents/skills/engineering" },
    { "path": "/home/dejanr/.agents/skills/productivity" }
  ]
}
```

Generate absolute paths from `config.home.homeDirectory` (or reference the Nix store sources) rather than hard-coding a username. The manifest does not expand `~`. Preserve complete skill directories so relative scripts and references work. Prefer generating the list of category directories from the source layout instead of maintaining a second skill inventory. Keep the existing Pi-only skills private to Pi.

`agents.nix` now includes Antigravity in its enable condition, so the shared files and tools are available even on an Antigravity-only host. If the installed release does not support manifests or following the Home Manager links, fall back to a generated flat directory of skill links under `~/.gemini/config/skills/`.

The current 40 skill files are all below the documented 24,000-byte preloading ceiling and 800-line per-read ceiling. Discovery does not establish behavioral portability: workflows with harness-specific tool names, session APIs, or delegation assumptions still need review. `/skills` and `/skills reload` provide native discovery inspection. Sources: [discovery][discovery], [skills][skills], [CLI reference][cli].

## Settings and mutable state

The public [JSON Schema][schema] documents `editorMode = "vim"`, `altScreenMode = "always"` (full-screen TUI), `colorScheme = "terminal"`, `showTips = false`, and `useG1Credits = false` (no automatic credit overage). It also documents a native notifications toggle. Telemetry is account-managed, not a supported persistent JSON setting in the current schema. No automatic update setting or managed settings layer was identified in that schema.

The TUI writes settings on changes. Avoid symlinking all of `settings.json` to the immutable Nix store. Installed `agy --help` confirms `--settings` accepts inline JSON or a file and applies it only for the current session, without saving it. This is a suitable candidate for a thin wrapper with explicit Nix-owned overrides after verifying precedence. Alternatively start with writable settings and only declaratively manage the resources that do not require mutation.

The module sets `agentMode = "accept-edits"` and `toolPermission = "always-proceed"` for unattended workspace edits and ordinary command execution, per the user's preference. Explicit ask/deny rules remain effective. This setting also applies to web and MCP tools; use it only in trusted workspaces. No outside-workspace access or sandbox settings are explicitly overridden. Hosts can override the managed settings through `modules.home.cli.antigravity.settings`.

Leave login, trust, account preferences, session logs, memories, and credentials outside Nix. Use Nix for package updates rather than `agy update`. See [execution modes](https://antigravity.google/docs/cli/modes/).

## MCP and terminal integrations

The native MCP schema supports `command`, `args`, and `env` for stdio, or `serverUrl` (also accepts `url`) for Streamable HTTP. This fits the repository's existing Draw stdio server and optional ExcalidrawZ endpoint. Pi-specific descriptions and exposure settings need not be copied. Antigravity's MCP manager writes the global config file; consider a separate declarative local plugin for managed servers so the interactive global config can remain writable. Verify plugin discovery and any namespacing before adopting it. Sources: [MCP][mcp], [plugins][plugins], [build plugins][build-plugins].

The [status line][status] and [title][title] receive the same client-side JSON, including `cwd`, `conversation_id`, `conversation_title`, `context_window.used_percentage`, `model`, `quota`, `agent_state`, and `tool_confirmation_pending`. The documented state values include idle, working, tool_use, reviewing, authenticating, initializing, and error. The status command is invoked on state changes (at most once per 300 ms, with a five-second timeout). Native usage and session-title commands are documented too.

This is a good fit for the existing Grok status-line and tmux integration design: share Git/direnv display helpers when useful, normalize the Antigravity payload in its own adapter, and use separate pane metadata. Confirm actual busy/idle transitions and terminal behavior on the installed version before changing tmux rendering. `~/.gemini/config/hooks.json` supports SessionStart, PreToolUse, PostToolUse, PreInvocation, PostInvocation, and Stop; prefer client-side status for frontend-specific tmux state instead of inferring it from hooks. No native direnv loading option was found; begin with the existing shell's direnv integration and verify child terminal commands inherit the approved environment. Do not independently source `.envrc` from status scripts.

For everyday use, native `/diff`, `/rename`, `/usage`, `/model`, `/effort`, `/context`, and `/skills` cover much of the existing workflow. The Hunk tmux review shortcut can remain independent of the agent runtime. Sources: [CLI reference][cli], [status line][status], [title][title], [hooks][hooks].

## Suggested sequence

1. Create the Antigravity module and default-enable it from `dev.nix` to preserve the existing installation. Include it in shared resource activation. Add global instructions and skill discovery only.
2. Inspect the loaded skills in an authenticated local session, including a nested skill and its helper scripts. Confirm global and project instructions are found. If needed, use the generated flat directory fallback.
3. Add shared MCP definitions and session settings after confirming that interactive preferences remain writable.
4. Add the status line, title, quota display, and tmux adapter only after observing real session payloads. Keep Pi and Grok behavior unchanged.

The current documentation and published schema may describe newer releases than 1.5.3. The installed CLI's changelog confirms one-level manifest scanning was introduced in 1.2.10. Locally verified: the installed version, `--settings` help, `agy mcp` and `agy plugin` help, existing shared paths, and skill inventory. The new module evaluates on omega, dejli and the work Mac, and remains disabled on zima. The generated wrapper and manifest build on omega; the wrapper reports 1.5.3, forwards MCP help, and the manifest points to exactly 40 distinct skill directories in the installed shared tree. Authenticated discovery, actual permission behavior, symlink traversal in the CLI, and session payloads have not yet been verified.

[discovery]: https://antigravity.google/docs/customization-discovery/
[rules]: https://antigravity.google/docs/rules/
[skills]: https://antigravity.google/docs/skills.md
[mcp]: https://antigravity.google/docs/mcp/
[hooks]: https://antigravity.google/docs/hooks.md
[settings]: https://antigravity.google/docs/settings/
[cli-settings]: https://antigravity.google/docs/cli/using/
[schema]: https://antigravity.google/schemas/v1/settings.json
[status]: https://antigravity.google/docs/cli/statusline/
[title]: https://antigravity.google/docs/cli/title/
[cli]: https://antigravity.google/docs/cli/reference/
[plugins]: https://antigravity.google/docs/plugins/
[build-plugins]: https://antigravity.google/docs/build-plugins/
