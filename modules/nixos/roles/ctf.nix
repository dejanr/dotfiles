{
  config,
  pkgs,
  lib,
  ...
}:

let
  cfg = config.modules.nixos.roles.ctf;
  podmanDockerConfig = pkgs.writeTextDir "config.json" ''
    { "auths": { } }
  '';
  podmanDockerCompat = pkgs.writeShellScriptBin "docker" ''
    export DOCKER_CONFIG="''${DOCKER_CONFIG:-${podmanDockerConfig}}"
    export CONTAINER_HOST="''${CONTAINER_HOST:-unix:///run/podman/podman.sock}"
    export REGISTRY_AUTH_FILE="''${REGISTRY_AUTH_FILE:-$HOME/.config/containers/auth.json}"
    exec ${lib.getExe pkgs.podman} --remote --url unix:///run/podman/podman.sock "$@"
  '';
in
{
  options.modules.nixos.roles.ctf.enable = lib.mkEnableOption "local CTF development";

  config = lib.mkIf cfg.enable {
    age.secrets.work_hosts.file = ../../../secrets/work_hosts.age;

    system.activationScripts.workHosts = {
      deps = [
        "agenix"
        "etc"
      ];
      text = ''
        install -m 0644 /etc/static/hosts /run/hosts
        cat ${config.age.secrets.work_hosts.path} >> /run/hosts
        ln -sfn /run/hosts /etc/hosts
      '';
    };

    virtualisation.podman = {
      enable = true;
      dockerCompat = lib.mkForce false;
      dockerSocket.enable = true;
    };

    # The host maps local-* hosts to 127.0.0.1; containers must resolve them through network aliases.
    virtualisation.containers.containersConf.settings.containers.base_hosts_file = "none";

    home-manager.users.dejanr.modules.home.cli.jira.enable = true;

    home-manager.users.dejanr.home.packages = with pkgs; [
      microsoft-rush
      podman-compose
      glab
      mongosh
      pm2
      # framework/e2e-tests/rendering-nginx runs the opm-nginx configs on OpenResty with a local redis-server.
      openresty
      redis
    ];

    environment.systemPackages = [ podmanDockerCompat ];
    users.users.dejanr.extraGroups = [ "podman" ];
    networking.firewall.trustedInterfaces = [
      "podman0"
      "podman1"
    ];

    security.pki.certificateFiles = [ ../../../certs/ctf-local-root.crt ];
    systemd.tmpfiles.rules = [ "d /tmp/localstack 0777 root root -" ];

    # APP_ENV=local_e2e hardcodes these compose service names; rush cli serves them on localhost.
    networking.hosts."127.0.0.1" = [
      "mongo"
      "editor-redis"
      "redis"
      "localstack"
      "s3-local"
    ];

    modules.nixos.roles.hosts = {
      enable = true;
      blocklist.enable = false;
    };
  };
}
