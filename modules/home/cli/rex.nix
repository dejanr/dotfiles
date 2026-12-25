{
  config,
  inputs,
  lib,
  osConfig,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.rex;
in
{
  imports = [ inputs.rex.homeManagerModules.default ];

  options.modules.home.cli.rex.enable = lib.mkEnableOption "Rex, with a personal server on Linux";

  config = lib.mkIf cfg.enable {
    programs.rex = {
      enable = true;
      sshGuard = lib.mkDefault config.programs.ssh.enable;
    };

    # On macOS the Rex app runs the server.
    services.rex = lib.mkIf pkgs.stdenv.hostPlatform.isLinux {
      enable = true;
      tailscale = {
        enable = true;
        hostname = "rex-${osConfig.networking.hostName}";
      };
    };
  };
}
