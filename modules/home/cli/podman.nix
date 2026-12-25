{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.podman;
  dockerCompat = pkgs.writeShellScriptBin "docker" ''
    exec ${lib.getExe pkgs.podman} "$@"
  '';
  # The default SSH connection fails on post-quantum keys in ~/.ssh/known_hosts.
  machineSocket = "unix://$(getconf DARWIN_USER_TEMP_DIR)podman/podman-machine-default-api.sock";
in
{
  options.modules.home.cli.podman = {
    enable = lib.mkEnableOption "Podman with a docker-compatible CLI";
  };

  config = lib.mkIf cfg.enable {
    home.packages = [
      pkgs.podman
      pkgs.docker-compose
      dockerCompat
    ];

    home.sessionVariables = lib.mkIf pkgs.stdenv.hostPlatform.isDarwin {
      CONTAINER_HOST = machineSocket;
      DOCKER_HOST = machineSocket;
    };

    xdg.configFile."containers/containers.conf".text = ''
      [engine]
      compose_warning_logs = false
    '';
  };
}
