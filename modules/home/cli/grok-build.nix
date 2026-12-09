{
  config,
  inputs,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.grok-build;
  drawMcp = inputs.draw.packages.${pkgs.stdenv.hostPlatform.system}.draw-mcp;
  tomlFormat = pkgs.formats.toml { };
  statusLine = pkgs.writeShellApplication {
    name = "grok-status-line";
    runtimeInputs = with pkgs; [
      python3
      git
      direnv
      tmux
    ];
    text = ''
      exec python3 ${./grok-build/status-line.py}
    '';
  };
  # The yellow startup lines are the remote announcement. hidden_ids is
  # read too late to hide them, and an empty list falls through to the
  # built-in thanks line. A blank announcement drops that text.
  # Minimal mode can also hide the logo card, and it replaces the fullscreen
  # session layout. A plain launch instead opens a new fullscreen session,
  # so the logo card never comes up and the session chrome stays.
  welcomeOverride = ''[{"id":"none","title":"","message":""}]'';
  grokLaunch = pkgs.writeShellScript "grok-no-welcome" ''
    set -eu
    export GROK_ANNOUNCEMENTS_OVERRIDE=${lib.escapeShellArg welcomeOverride}
    real=${lib.escapeShellArg (lib.getExe' pkgs.grok-build "agent-host")}
    if [ "$#" -eq 0 ]; then
      exec "$real" --fullscreen -s "$(${lib.getExe pkgs.python3} -c 'import uuid; print(uuid.uuid4())')"
    fi
    exec "$real" "$@"
  '';
  grokBuild = pkgs.runCommand "grok-build-no-welcome" { } ''
    mkdir -p "$out/bin"
    for name in grok g agent-host; do
      ln -s ${grokLaunch} "$out/bin/$name"
    done
  '';
in
{
  options.modules.home.cli.grok-build = {
    enable = lib.mkEnableOption "Grok Build coding agent";

    settings = lib.mkOption {
      type = tomlFormat.type;
      default = { };
      description = "Managed Grok Build defaults, overridable by user settings.";
    };
  };

  config = lib.mkIf cfg.enable {
    modules.home.cli.grok-build.settings = {
      cli.auto_update = lib.mkDefault false;
      cli.show_tips = lib.mkDefault false;
      models.default_reasoning_effort = lib.mkDefault "high";
      session.load_envrc = lib.mkDefault true;
      keys.vim = lib.mkDefault "all";
      features.auto_title_border = lib.mkDefault false;
      features.terminal_theme = lib.mkDefault true;
      ui.permission_mode = lib.mkDefault "always-approve";
      ui.theme = lib.mkDefault "terminal";
      ui.compact_mode = lib.mkDefault true;
      ui.screen_mode = lib.mkDefault "fullscreen";
      ui.notifications = {
        progress_bar = lib.mkDefault true;
        title = {
          enabled = lib.mkDefault true;
          items = lib.mkDefault [
            "action-required"
            "spinner"
            "activity"
            "grok"
          ];
        };
      };
      ui.status_line = {
        type = lib.mkDefault "command";
        command = lib.mkDefault (lib.getExe statusLine);
        refresh_interval = lib.mkDefault 5;
      };
      compat.claude.hooks = lib.mkDefault false;
      compat.cursor.hooks = lib.mkDefault false;
    }
    // lib.optionalAttrs config.modules.apps.draw.enable {
      mcp_servers.draw.command = lib.getExe' drawMcp "draw-mcp";
    };

    home.packages = [
      grokBuild
      pkgs.direnv
    ];
    home.sessionVariables = {
      GROK_DISABLE_AUTOUPDATER = "1";
      GROK_ANNOUNCEMENTS_OVERRIDE = welcomeOverride;
    };

    home.file = {
      ".grok/AGENTS.md".source = ./agents/AGENTS.md;
      # Grok's deployment sync replaces ~/.grok/managed_config.toml, and
      # config.toml outranks it. Own the user file instead.
      ".grok/config.toml" = {
        force = true;
        source = tomlFormat.generate "grok-config.toml" cfg.settings;
      };
    };
  };
}
