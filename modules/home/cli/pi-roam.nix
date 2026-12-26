{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.pi-roam;
  jsonFormat = pkgs.formats.json { };
  piRoam = import ./pi-roam/package.nix {
    inherit pkgs lib;
  };
  piRoamPlugins = import ./pi-roam/plugins.nix {
    inherit pkgs lib;
  };
  piRoamCli =
    if cfg.publicHosts == [ ] then
      piRoam
    else
      pkgs.symlinkJoin {
        name = "pi-roam-wrapped";
        paths = [ piRoam ];
        nativeBuildInputs = [ pkgs.makeWrapper ];
        postBuild = ''
          wrapProgram $out/bin/pi-roam \
            --set-default PI_ROAM_PUBLIC_HOSTS "${lib.concatStringsSep "," cfg.publicHosts}" \
            --set-default PI_ROAM_PUBLIC_ORIGIN "https://${lib.head cfg.publicHosts}"
        '';
      };
in
{
  options.modules.home.cli.pi-roam = {
    enable = lib.mkEnableOption "Pi Roam server";

    port = lib.mkOption {
      type = lib.types.port;
      default = 8799;
      description = "Port Pi Roam listens on locally.";
    };

    publicHosts = lib.mkOption {
      type = lib.types.listOf lib.types.str;
      default = [ ];
      description = "Host names seeded into Pi Roam's public-address store so the reverse proxy Host header is accepted.";
    };
  };

  config = lib.mkIf cfg.enable {
    home.packages = [ piRoamCli ];

    xdg.configFile."pi/server/default/pi.json".source = jsonFormat.generate "pi-roam-pi.json" {
      port = cfg.port;
      # Plugins off on every machine (the Plugins page's switches: reproducible, not per-Pi).
      plugins = {
        off = [ "pi.onboarding" ];
      };
    };

    # The plugins of this repository, in the Pi's own plugin folder: loaded by Apply, no install per machine.
    xdg.configFile."pi/server/default/plugins/review".source = piRoamPlugins.review;
    xdg.configFile."pi/server/default/plugins/todos".source = piRoamPlugins.todos;

    systemd.user.services.pi-roam = lib.mkIf pkgs.stdenv.hostPlatform.isLinux {
      Unit = {
        Description = "Pi Roam server";
        Wants = [ "network-online.target" ];
        After = [ "network-online.target" ];
      };
      Service = {
        ExecStart = "${piRoamCli}/bin/pi-roam server";
        Restart = "on-failure";
        RestartSec = "5s";
        Environment =
          [
            "PATH=${config.home.profileDirectory}/bin:/run/current-system/sw/bin:/usr/bin:/bin"
          ]
          ++ lib.optional (cfg.publicHosts != [ ]) "PI_ROAM_PUBLIC_HOSTS=${lib.concatStringsSep "," cfg.publicHosts}";
      };
      Install = {
        WantedBy = [ "default.target" ];
      };
    };

    launchd.agents.pi-roam = lib.mkIf pkgs.stdenv.hostPlatform.isDarwin {
      enable = true;
      config = {
        ProgramArguments = [
          "${piRoamCli}/bin/pi-roam"
          "server"
        ];
        RunAtLoad = true;
        KeepAlive = true;
        StandardOutPath = "${config.home.homeDirectory}/Library/Logs/pi-roam.log";
        StandardErrorPath = "${config.home.homeDirectory}/Library/Logs/pi-roam.err.log";
        EnvironmentVariables =
          {
            PATH = "${config.home.profileDirectory}/bin:/run/current-system/sw/bin:/usr/bin:/bin:/usr/sbin:/sbin";
          }
          // lib.optionalAttrs (cfg.publicHosts != [ ]) {
            PI_ROAM_PUBLIC_HOSTS = lib.concatStringsSep "," cfg.publicHosts;
          };
      };
    };
  };
}
