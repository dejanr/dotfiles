{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.grok-build;
  tomlFormat = pkgs.formats.toml { };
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
      ui.status_line = {
        type = lib.mkDefault "builtin";
        items = lib.mkDefault [
          "cwd"
          "model"
          "context"
          "session-name"
        ];
      };
      compat.claude.hooks = lib.mkDefault false;
      compat.cursor.hooks = lib.mkDefault false;
    };

    home.packages = [ pkgs.grok-build ];
    home.sessionVariables.GROK_DISABLE_AUTOUPDATER = "1";

    home.file = {
      ".grok/AGENTS.md".source = ./agents/AGENTS.md;
      ".grok/managed_config.toml".source = tomlFormat.generate "grok-managed-config.toml" cfg.settings;
    };
  };
}
