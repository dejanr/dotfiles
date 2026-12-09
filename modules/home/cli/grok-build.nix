{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.grok-build;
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
    };

    home.packages = [
      pkgs.grok-build
      pkgs.direnv
    ];
    home.sessionVariables.GROK_DISABLE_AUTOUPDATER = "1";

    home.file = {
      ".grok/AGENTS.md".source = ./agents/AGENTS.md;
      ".grok/managed_config.toml".source = tomlFormat.generate "grok-managed-config.toml" cfg.settings;
    };
  };
}
