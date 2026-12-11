{
  config,
  lib,
  pkgs,
  inputs,
  ...
}:

let
  cfg = config.modules.home.cli;
in
{
  config =
    lib.mkIf
      (cfg.pi-dev.enable || cfg.grok-build.enable || cfg.antigravity.enable || cfg.cursor-agent.enable)
      {
        home.file.".agents/skills".source = ./agents/skills;

        home.packages = [
          inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.cccc
          pkgs.jq
        ];
      };
}
