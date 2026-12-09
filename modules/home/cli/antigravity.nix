{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.antigravity;
  jsonFormat = pkgs.formats.json { };
  skillRoot = "${config.home.homeDirectory}/.agents/skills";
  skillCategories = lib.filterAttrs (
    name: type: type == "directory" && !(builtins.pathExists (./agents/skills + "/${name}/SKILL.md"))
  ) (builtins.readDir ./agents/skills);
  skillPaths = [
    skillRoot
  ]
  ++ map (name: "${skillRoot}/${name}") (builtins.attrNames skillCategories);
  settingsFile = jsonFormat.generate "antigravity-settings.json" cfg.settings;
  antigravity = pkgs.writeShellScriptBin "agy" ''
    exec ${lib.getExe' pkgs.antigravity-cli "agy"} --settings ${settingsFile} "$@"
  '';
in
{
  options.modules.home.cli.antigravity = {
    enable = lib.mkEnableOption "Antigravity CLI coding agent";

    settings = lib.mkOption {
      type = jsonFormat.type;
      default = { };
      description = "Managed Antigravity CLI session settings.";
    };
  };

  config = lib.mkIf cfg.enable {
    modules.home.cli.antigravity.settings = {
      agentMode = lib.mkDefault "accept-edits";
      toolPermission = lib.mkDefault "always-proceed";
      editorMode = lib.mkDefault "vim";
      colorScheme = lib.mkDefault "terminal";
      altScreenMode = lib.mkDefault "always";
      showTips = lib.mkDefault false;
      useG1Credits = lib.mkDefault false;
    };

    home.packages = [ antigravity ];

    home.file = {
      ".gemini/AGENTS.md".source = ./agents/AGENTS.md;
      ".gemini/config/skills.json".source = jsonFormat.generate "antigravity-skills.json" {
        entries = map (path: { inherit path; }) skillPaths;
      };
    };
  };
}
