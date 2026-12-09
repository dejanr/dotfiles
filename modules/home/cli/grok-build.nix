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
      models.default_reasoning_effort = lib.mkDefault "high";
      session.load_envrc = lib.mkDefault true;
      features.auto_title_border = lib.mkDefault true;
      features.terminal_theme = lib.mkDefault true;
      ui.permission_mode = lib.mkDefault "always-approve";
      ui.theme = lib.mkDefault "terminal";
      ui.compact_mode = lib.mkDefault true;
      ui.notifications = {
        progress_bar = lib.mkDefault true;
        title.enabled = lib.mkDefault true;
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
      pkgs.grok-build
      pkgs.direnv
    ];
    home.sessionVariables.GROK_DISABLE_AUTOUPDATER = "1";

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
