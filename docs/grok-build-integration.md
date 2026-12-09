# Grok Build integration

## Implementation status

The independent Grok module and shared instructions/skills are implemented in the dotfiles source. There are 40 shared skills and two retained Pi-local skills (`pi-dev-upgrade` and `pi-share`). The direnv, session topic, and terminal signal integrations are implemented using native Grok settings and a client status-line adapter. Shared MCP and other extension adapters remain follow-ups. No host activation has been performed.

## Recommendation

Give Grok Build its own Home Manager module. Share instruction files, portable Agent Skills, and MCP server definitions with Pi; keep the runtime configuration and extension adapters independent. Prefer the standard `~/.agents/skills` discovery directory over a custom synchronization mechanism.

## Research findings

Research is based on the installed Grok `2.0.15` (public `1.0.106`, unified), the installed Pi `1.8.0` documentation and resource loader, and the official sources below. The bundled Grok guide is the version-specific reference where the public website differs.

| Resource | Pi | Grok | Sharing approach |
| --- | --- | --- | --- |
| Global instructions | `~/.pi/agent/AGENTS.md` | `~/.grok/AGENTS.md` or `~/.grok/rules/*.md` | Two Home Manager links to one source |
| Project instructions | `AGENTS.md` | `AGENTS.md` | Existing repo files, unchanged |
| Portable skills | `~/.agents/skills/` | `~/.agents/skills/` | One installation, including supporting scripts and references |
| Private skills | `~/.pi/agent/skills/` | `~/.grok/skills/` | Separate harness-specific skills |
| Prompt commands | `~/.pi/agent/prompts/` | `~/.grok/commands/` or skills | Convert portable prompts to skills when useful |
| Tool integrations | `mcp.json`, TypeScript extensions | `[mcp_servers]` in TOML, plugins | Shared MCP endpoints, separate config serialization |
| Lifecycle logic | Pi extension events | JSON hooks invoking commands or HTTP endpoints | Share standalone helpers, not hook wrappers |
| UI, providers, auth, sessions | Pi-specific | Grok-specific | Do not share |

Sources: [Grok project rules][grok-rules], [skills and plugins][grok-skills], [settings][grok-settings], [MCP][grok-mcp], [hooks][grok-hooks]; Pi bundled `docs/skills.md`, `docs/mcp.md`, `docs/extensions.md`, and `dist/core/package-manager.js` (user `.agents/skills` discovery).

### Local verification

Using a temporary home and `grok inspect --json`, without signing in or making an inference request:

- A `~/.agents/skills` directory symlink to the existing source tree discovered all 42 skill definitions, including nested engineering and productivity skills. Repeating with the actual Home Manager Nix store directory also discovered all 42.
- A symlinked `~/.grok/AGENTS.md` appeared as a global instruction file. A symlink under `~/.grok/rules/` also worked.
- `~/.grok/managed_config.toml` appeared as a managed configuration layer. A dummy stdio MCP declaration in it appeared in the MCP inventory even with a separate user `config.toml` present. No server was started.
- An untrusted temporary project did not load its `AGENTS.md`. Keep normal per-project trust checks enabled.

Discovery is not proof that each skill's workflow is portable; those need individual review.

After implementing the shared layout, a temporary home using the evaluated Home Manager sources and generated TOML discovered all 39 shared skills via `grok inspect --json`, and Pi's offline RPC `get_commands` returned all 42 skill commands. Linux host evaluation passed for `framework` (both), `zima` (Pi only), and `dejli` (Grok only). Darwin's Grok settings evaluated; evaluating all its Home Manager files requires an existing Darwin-only Obsidian plugin build unavailable on this Linux host. Pi extension typechecking passed. After moving `security-audit` unchanged into the shared directory, both discovery checks were repeated: Grok now lists 40 skills and Pi still lists 42.

### Grok configuration and writable state

Grok uses `~/.grok/config.toml` for user settings and `pager.toml` for appearance. It writes user config from `/settings`, `/vim-mode`, and other commands. Its installed guide explicitly says it follows a user config symlink to its referent on write, so pointing `config.toml` at an immutable Nix store file would break those saves.

Use `~/.grok/managed_config.toml` for declarative defaults and leave `config.toml` writable. User settings override managed defaults. This layer is also used by enterprise-managed deployments; if enrolling in one later, coordinate ownership rather than overwriting its config. Do not use `requirements.toml` to enforce personal preferences. `GROK_CONFIG_PATH` is not a general substitute: its overlay allowlist excludes discovery sources and MCP settings.

Initial defaults (implemented, not yet activated):

```toml
[cli]
auto_update = false

[models]
default_reasoning_effort = "high"

[session]
load_envrc = true

[features]
auto_title_border = true

[ui.notifications]
progress_bar = true

[ui.notifications.title]
enabled = true

[ui.status_line]
type = "command"
command = "/nix/store/...-grok-status-line/bin/grok-status-line"
refresh_interval = 5

[compat.claude]
hooks = false

[compat.cursor]
hooks = false
```

Let Grok choose the account's default coding model initially. Disable its automatic updater (`GROK_DISABLE_AUTOUPDATER=1` as well as the CLI default) because the overlay owns the binary version. Login, tokens, memory, trust decisions, logs, sessions, and user preferences stay writable and outside Nix. Grok scans Claude and Cursor skills, rules, MCP, and hooks by default. Disable their hook discovery initially; leave other compatibility surfaces at their defaults.

Sources: [settings][grok-settings]; installed Grok guide `05-configuration.md` (precedence, config saves, environment overlay, harness compatibility), `26-config-reference.md` (managed layer and auto-updater), `25-status-line.md`.

## Proposed repository layout

```text
modules/home/cli/
├── agents.nix                 # Shared Home Manager resources and settings
├── agents/
│   ├── AGENTS.md              # Common global guidelines
│   └── skills/                # Portable SKILL.md packages
├── pi-dev.nix                 # Pi adapter, settings, package and MCP JSON
├── pi-dev/
│   ├── extensions/            # Existing Pi TypeScript extensions
│   ├── skills/                # Pi-only skills
│   ├── nix/
│   ├── prompts/
│   └── themes/
├── grok-build.nix             # Grok adapter, package and managed TOML
└── grok-build/                # Add only when Grok-only hooks or skills are needed
```

`agents.nix` activates shared assets if either agent is enabled. The two adapters reference the shared guidelines separately. No agent should need the other agent's module enabled. Install the common skills once at `.agents/skills`; avoid duplicate discovery through `.pi/agent/skills` and `.grok/skills`.

The existing package, `overlays/90-apps/grok-build.nix`, is already pinned for four Linux and Darwin architectures and exposes `grok`. Reuse it unchanged. Remove `grok-build` from the raw `dev.nix` package list, replacing it with `modules.home.cli.grok-build.enable = lib.mkDefault true` when the development module is enabled to preserve existing host behavior. Allow hosts to opt out or enable Grok independently.

### Skills migration

Move portable skills into the shared directory with their complete supporting assets. Most text-based engineering workflows and shell-based tools can be shared directly. Review skill frontmatter and tool names against both loaders; Grok uses `/name`, Pi uses `/skill:name`, and skill-specific model overrides are not a portable contract.

- Keep `pi-dev-upgrade` and `pi-share` Pi-specific initially.
- Generalize maintenance skills such as `skill-discovery`, `chat-to-skill`, and `improve-skill` so they know the common source, can identify the active harness, and do not attempt to write into Nix store paths.
- Review delegation-dependent skills for the available subagent mechanism and a fallback when none is available. Keep the same task contract rather than duplicating entire skill bodies.
- Fix existing hard-coded paths in `web-browser`, `openscad`, `nvim-config`, `ghidra.nix` (`GHIDRA_DECOMPILE_SCRIPTS`), the top-level `AGENTS.md`, and relevant docs. Preserve existing project skill configuration lookup conventions during this migration.
- Pi's `prompt-model` extension now resolves skills by name from Pi's loaded skill inventory, including nested and shared skills.
- Review supporting tool availability on a Grok-only host: for example, Pi currently installs the `cccc` package. Move dependencies of shared skills to common ownership where needed.
- Exclude resource-only directories from `modules/home/default.nix` auto-import if they contain non-module Nix files.

### Extensions and MCP

Every current local Pi extension declares `@earendil-works/pi-coding-agent` as a peer dependency; several also depend on Pi's TUI or AI packages. Grok's documented plugins are collections of skills, commands, agents, hooks, MCP and LSP servers, not Pi-compatible TypeScript modules. Do not attempt to load Pi packages into Grok.

| Pi integration | Grok equivalent or adaptation | Priority |
| --- | --- | --- |
| `footer` | Native status line first; optional command consuming Grok's JSON for Git and direnv status | First follow-up |
| `review` | Shared Hunk CLI workflow or skill; existing tmux review integration | High |
| `commit`, `commit-all` | Shared commit workflow with an explicit approval step, keeping Pi's existing UI | High |
| `session-topic` | Native automatic titles and `/rename`, tmux topic bridge with existing worktree metadata | Implemented |
| `direnv` | Native `.envrc` loading, allowed/blocked indicator in the status line | Implemented |
| `terminal-signals` | Native terminal progress and titles; tmux running/unread dots | Implemented |
| `cwd-history` | Inspect native behavior before adding an adapter | Later |
| `answer`, `loop`, `prompt-model` | Evaluate native question UI, `/goal`, skills and model selection before porting | Later |
| `websearch`, `usage-bars` | Start with Grok's built-in search and `/usage` | Native |
| `tenstorrent`, `ds4`, `cursor-provider` | Keep Pi-specific; separate Grok model configuration only if needed and supported | Out of scope |

Extract reusable behavior behind plain CLI scripts or MCP interfaces when it has real consumers in both agents. Keep lifecycle and UI adapters thin. Do not build an abstraction over every extension up front.

### Implemented terminal integrations

`modules/home/cli/grok-build/status-line.py` consumes Grok's documented status-line JSON from the TUI. It displays the working directory, branch, direnv approval status, model, context usage, and session title. It reuses the existing `pi-session-topic` Git worktree metadata as a fallback before Grok names the session. Use `/rename <title>` or `/rename --auto` for native session naming. The existing tmux `Ctrl+S` then `r` Hunk keybinding continues to review the recorded worktree base; no model-driven `/diff` command is necessary.

The adapter sets Grok-specific pane options: `@grok_topic`, `@grok_session_id`, `@grok_pane_running`, and `@grok_unread`. The tmux configuration renders them alongside Pi's existing topic and running/unread indicators, clears unread state on focus, and ignores stale Grok options when the pane no longer runs Grok. Progress OSC sequences and terminal title updates are handled by Grok itself. The status line is client-side rather than a backend session hook, so it does not confuse a shared daemon's environment with the frontend's tmux pane. It only tracks turns for the session whose status line is currently rendered, not hidden tabs in Grok's own dashboard or headless runs. It never executes `.envrc` itself or changes sandbox permissions.

Local tests: `python3 modules/home/cli/grok-build/test_status_line.py -v`. The tests exercise Git worktree title fallback, direnv approval status without executing `.envrc`, and busy/idle/unread/renaming transitions against an isolated tmux server. The generated Home Manager TOML and helper package build, and the evaluated tmux configuration was exercised with synthetic Grok status payloads. Live authenticated Grok turn behavior has not been tested.

Start shared MCP support with the existing Draw stdio server and optional ExcalidrawZ HTTP endpoint. A common Nix definition can provide server names, `command`/`args` or `url`, and enable conditions, which Pi renders as `mcpServers` JSON and Grok as `mcp_servers` TOML. Only map fields supported by each client; Pi-specific `description`, timeout and exposure semantics need not be carried over. Preserve the existing Pi options during migration. Keep app-specific Pi adapters such as Blender `extraExtensions` and the Figma Pi package independent unless a standalone MCP interface is verified. Credentials remain runtime-managed, never in the Nix store.

Sources: [Grok plugins][grok-skills], [hooks][grok-hooks], [MCP][grok-mcp]; bundled Grok guides `04-slash-commands.md`, `09-plugins.md`, `10-hooks.md`, `25-status-line.md`; repo `modules/home/cli/pi-dev/extensions/README.md`, extension package manifests, and `pi-dev.nix`.

## Implementation sequence

1. Add the Grok module and managed settings, preserve development-host installation behavior, and link the existing global guidelines temporarily from their current source. Verify that Grok launches and persists user preferences without touching Nix-owned files.
2. Extract shared guidelines and portable skills to `agents/`. Update both modules, skill references, and Pi prompt resolution. Maintain one definition per portable skill and keep Pi-only resources separate.
3. Move common MCP server definitions to shared configuration and render the native schema for each agent. Confirm discovery and tool inventory with both clients.
4. Evaluate native Grok equivalents in real use. Add small adapters for the Hunk review, commit workflow, status line, and session titles only where there is a gap. Leave existing Pi extensions and provider packaging intact otherwise.

Before activation, evaluate the module with Pi only, Grok only, and both enabled, on the repository's Linux and Darwin host configurations. Confirm common skill discovery without duplicate entries and verify that helper scripts resolve. After activation, use `grok inspect --json` and Pi's resource inventory to check loaded instructions and skills; use `grok mcp list` and `pi mcp list` for MCP configuration. Smoke-test a portable skill in both agents and a Grok settings save. Do not activate a host automatically as part of this research.

## Sources

- [Grok Build settings][grok-settings]
- [Grok Build AGENTS.md][grok-rules]
- [Grok Build skills, plugins and marketplaces][grok-skills]
- [Grok Build hooks][grok-hooks]
- [Grok Build MCP servers][grok-mcp]
- Version-matched Grok documentation extracted by the installed binary at `~/.grok/docs/user-guide/` (especially chapters 05, 07–10, 12, 25 and 26).
- Pi installed coding-agent documentation (`docs/skills.md`, `docs/extensions.md`, `docs/mcp.md`) and resource discovery implementation (`dist/core/package-manager.js`).
- [Agent Skills specification](https://agentskills.io/specification).

[grok-settings]: https://docs.x.ai/build/settings
[grok-rules]: https://docs.x.ai/build/features/project-rules
[grok-skills]: https://docs.x.ai/build/features/skills-plugins-marketplaces
[grok-hooks]: https://docs.x.ai/build/features/hooks
[grok-mcp]: https://docs.x.ai/build/features/mcp-servers
