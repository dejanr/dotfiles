{
  config,
  inputs,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.cursor-agent;
  jsonFormat = pkgs.formats.json { };
  drawMcp = inputs.draw.packages.${pkgs.stdenv.hostPlatform.system}.draw-mcp;
  mcpServers = lib.optionalAttrs config.modules.apps.draw.enable {
    draw.command = lib.getExe' drawMcp "draw-mcp";
  };
  settingsFile = jsonFormat.generate "cursor-cli-settings.json" cfg.settings;
  mcpFile = jsonFormat.generate "cursor-mcp.json" { inherit mcpServers; };
  mergeJson = pkgs.writeShellApplication {
    name = "cursor-merge-json";
    runtimeInputs = [ pkgs.jq ];
    text = ''
      target=$1
      managed=$2
      mkdir -p "$(dirname "$target")"
      if [ -L "$target" ]; then
        echo "Refusing to replace symlink: $target" >&2
        exit 1
      fi
      current=/dev/null
      if [ -e "$target" ]; then
        current=$target
      fi
      temp=$(mktemp "$target.XXXXXX")
      trap 'rm -f "$temp"' EXIT
      jq -e -s 'if all(.[]; type == "object") then reduce .[] as $obj ({}; . * $obj) else error("Expected JSON objects") end' \
        "$current" "$managed" > "$temp"
      mv -f "$temp" "$target"
    '';
  };
in
{
  options.modules.home.cli.cursor-agent = {
    enable = lib.mkEnableOption "Cursor CLI coding agent";

    settings = lib.mkOption {
      type = jsonFormat.type;
      default = { };
      description = "Cursor CLI settings merged into the writable user configuration on activation.";
    };
  };

  config = lib.mkIf cfg.enable {
    modules.home.cli.cursor-agent.settings = {
      version = lib.mkDefault 1;
      editor.vimMode = lib.mkDefault true;
      display.showThinkingBlocks = lib.mkDefault true;
      hints = lib.mkDefault false;
      approvalMode = lib.mkDefault "unrestricted";
      attribution.attributeCommitsToAgent = lib.mkDefault false;
      attribution.attributePRsToAgent = lib.mkDefault false;
      hasChangedDefaultModel = lib.mkDefault true;
      selectedModel = lib.mkDefault {
        modelId = "claude-opus-5-5";
        parameters = [
          {
            id = "context";
            value = "300k";
          }
          {
            id = "effort";
            value = "medium";
          }
          {
            id = "fast";
            value = "false";
          }
        ];
      };
    };

    home.packages = [ pkgs.cursor-cli ];
    home.file.".cursor/rules/shared-agents.mdc".text = ''
      ---
      description: Shared agent instructions
      alwaysApply: true
      ---
      ${builtins.readFile ./agents/AGENTS.md}
    '';

    home.activation.cursorAgentSettings = lib.hm.dag.entryAfter [ "writeBoundary" ] ''
      cursorConfigDir="''${CURSOR_CONFIG_DIR:-''${XDG_CONFIG_HOME:+$XDG_CONFIG_HOME/cursor}}"
      cursorConfigDir="''${cursorConfigDir:-$HOME/.cursor}"
      run ${lib.getExe mergeJson} "$cursorConfigDir/cli-config.json" ${settingsFile}
      ${lib.optionalString (mcpServers != { }) ''
        run ${lib.getExe mergeJson} "$HOME/.cursor/mcp.json" ${mcpFile}
      ''}
    '';
  };
}
