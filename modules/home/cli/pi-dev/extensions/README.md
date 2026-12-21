# Pi-dev Extensions

This directory contains pi-dev extensions packaged as pnpm workspaces. Each extension lives in its own folder with an `index.ts` and `package.json`, and the workspace root provides shared TypeScript + ESLint configuration.

## Layout

```
modules/home/cli/pi-dev/extensions/
├── package.json          # Workspace root (dev deps + scripts)
├── pnpm-workspace.yaml   # Workspace definition
├── tsconfig.json         # Shared TS config
├── eslint.config.mjs      # Shared ESLint config
├── <extension>/
│   ├── index.ts
│   └── package.json
```

## Quick Start

```bash
cd modules/home/cli/pi-dev/extensions
# Install workspace + extension deps
pnpm install
pnpm run typecheck
pnpm run lint
```

## Adding a New Extension

1. Create a new folder under `modules/home/cli/pi-dev/extensions/<name>`.
2. Add an `index.ts` with a default export function.
3. Add a `package.json` with a `pi.extensions` entry and the shared build script (`nix/scripts/build.mjs`).

Example `package.json`:

```json
{
  "name": "pi-extension-foo",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "pi": {
    "extensions": ["./dist/index.js"]
  },
  "peerDependencies": {
    "@earendil-works/pi-coding-agent": "*"
  },
  "scripts": {
    "build": "node ../../nix/scripts/build.mjs"
  }
}
```

## External Extensions

Third-party extensions are packaged separately under `../nix/extensions/`, exposed in
`flake.nix`, and linked into `~/.pi/agent/extensions/` by `../../pi-dev.nix`.
Keep their upstream sources pinned rather than copying them into this workspace.

- `usage-bars.nix`: [pi-usage-bars](https://github.com/hknet/pi-usage-bars), providing
  quota/balance status and `/usage`. It uses Pi's existing provider credentials
  and status API, so it works with our custom footer without replacing it.
  Polling runs every two minutes in interactive mode; long statuses may be
  truncated by the single-line footer.

Build and try usage bars without activating Home Manager:

```bash
nix build .#pi-usage-bars --no-link --print-out-paths
pi -e <printed-store-path>
```

After Home Manager activation, restart Pi or use `/reload`. Authenticate supported
providers with `/login`, then run `/usage`. To update the package, change its
version, source revision, and hash in `../nix/extensions/usage-bars.nix`, then rebuild.
Pi's core packages remain external to the bundle and are supplied by Pi at load time.

## Cursor Provider

`cursor-provider/` serves Cursor models to Pi through a local OpenAI-compatible
proxy. The proxy translates each request to Cursor's Connect/protobuf `AgentService`
and runs the HTTP/2 stream in a `h2-bridge.mjs` child process. It started as
[offbynan/pi-cursor-provider](https://github.com/offbynan/pi-cursor-provider) (MIT,
see `LICENSE`) and is now maintained here.

Diagnostics never go to stdout or stderr, because they would overwrite Pi's TUI.
Only the models in `cursor-provider/model-selection.ts` are offered: Opus 5.5
(medium, high), the newest Fable, Grok 4.7, Grok 4.5, the newest GPT Sol and
Astra, and Gemini 4 Hydrogen and Neon. Context windows come from the size Cursor puts in each model name.

Errors reach Pi through the provider response. Set `PI_CURSOR_PROVIDER_DEBUG=1`
for a private debug log, and `PI_CURSOR_PROVIDER_DEBUG_FILE` to choose its path.
Other settings:

| Variable | Purpose |
| --- | --- |
| `PI_CURSOR_CLIENT_VERSION` | Cursor CLI version to identify as |
| `PI_CURSOR_API_URL` | Cursor API origin; tests point it at a local double |
| `PI_CURSOR_ALL_MODELS` | Show every Cursor model, not only the curated list |
| `PI_CURSOR_BRIDGE_STALL_TIMEOUT_MS` | Silence before a turn fails as retryable |

Tests, from `cursor-provider/`:

- `pnpm run check`: typecheck and all offline tests. `e2e.test.ts` runs the pi-ai
  client, extension, proxy and real bridge process against `fake-cursor.ts`, an
  HTTP/2 Cursor double.
- `pnpm run test:cli`: runs your installed `pi` binary with the built extension
  against the double. Pi executes its real `read` tool through Cursor's MCP channel.
- `pnpm run test:live`: also runs that task against real Cursor with your own
  Pi login. This sends a synthetic prompt to Cursor, so it is opt-in.

The Nix build of `pi-dev-extensions` runs the typecheck, the offline tests and the
CLI test against the pi package from this flake, so a provider regression fails
the build.

## Session Topic

`/topic` shows the current task, its source, the checkout path, and the branch.
Use `/topic <title>` to override it for this Pi conversation, or `/topic --reset`
to clear the override. Tmux's `prefix f` records the original worktree title
and starting commit in the new worktree's Git metadata, so fresh Pi sessions
in that directory pick them up. The topic appears in the tmux window tab only.
If no topic or session name is set, tmux keeps its normal window label.

Run `/diff` in Pi or press `Ctrl+S` then `r` in tmux to open a live Hunk review.
Review tabs appear on the right of the tmux status bar as `diff - <checkout>`.
Both commands review the Git worktree against its recorded base, or against
`HEAD` if no base is recorded. Outside tmux, `/diff` shows the equivalent shell command.
In tmux, `Ctrl+S` then `z` reloads the config, and `Ctrl+S` then `Z` toggles pane zoom.

Pi's footer shows the folder, Git branch, direnv status, and diff counts,
with model and usage on the right when space allows. `+12 −4 ?2` means 12 tracked
lines added, 4 removed, and 2 untracked files. Counts are color-coded, padded
for up to four digits, and refresh after editing tools and every five seconds.

Interactive Pi sessions enable `set_topic` so the agent can name a new task.
The footer status and Hunk review are not sent to the model.

## Directory Model

Pi stores the per-directory model in `.pi/model.json` in the working directory.
When a session starts in that directory, the extension switches to the saved
model. Changing the model with `/model` or `Ctrl+P` writes the new model to
`.pi/model.json`, so the next session in that directory uses it.

The file is plain JSON:

```json
{
  "provider": "cursor",
  "model": "claude-opus-5-5"
}
```

The extension reads and writes `.pi/model.json` in the current working directory
only. It does not search parent directories. The file applies on every session
start in that directory.

## Testing Extensions

- **Typecheck:** `pnpm run typecheck`
- **Lint:** `pnpm run lint`
- **Build all extensions:** `nix develop -c bash -lc "cd modules/home/cli/pi-dev/extensions && pnpm install && pnpm run build"`

To test an extension in pi:

```bash
pi -e ./modules/home/cli/pi-dev/extensions/<name>/index.ts
```

Notes:
- Dependencies shared across extensions should be declared at the workspace root (`package.json`).
- Pin `@earendil-works/*` versions only in the workspace root; extension package peer dependencies should use `"*"` so local type resolution does not mix old pi-dev versions.
- Runtime dependencies specific to an extension should be listed in that extension’s `package.json` under `dependencies`.
- Peer dependencies are automatically marked as externals by the shared build script.
- The final extension builds are packaged via Nix (`modules/home/cli/pi-dev/nix/extensions.nix`), but this workspace setup supports local development and testing too.
