{
  config,
  lib,
  pkgs,
  ...
}:

with lib;
let
  cfg = config.modules.nixos.roles.sunshine;
  sunshineDisplay = pkgs.callPackage ../../home/gui/sunshine { };
  display = "${sunshineDisplay}/bin/sunshine-display";
in
{
  options.modules.nixos.roles.sunshine = {
    enable = mkEnableOption "Sunshine game streaming host";

    csrfAllowedOrigins = mkOption {
      type = types.listOf types.str;
      default = [ ];
      description = ''
        Web UI origins (scheme://host:port) allowed through Sunshine's CSRF
        protection. https://localhost:47990 is always allowed.
      '';
    };
  };

  config = mkIf cfg.enable {
    services.sunshine = {
      enable = true;
      openFirewall = false;
      capSysAdmin = true;
      settings = {
        upnp = "off";
        origin_web_ui_allowed = "lan";
        origin_pin_allowed = "lan";
        csrf_allowed_origins = concatStringsSep "," (
          [ "https://localhost:47990" ] ++ cfg.csrfAllowedOrigins
        );
      };
      applications = {
        env.PATH = "$(PATH):$(HOME)/.local/bin";
        apps = [
          {
            name = "Desktop";
            image-path = "desktop.png";
            prep-cmd = [
              {
                do = "${display} apply";
                undo = "${display} undo";
              }
            ];
          }
          {
            name = "Low Res Desktop";
            image-path = "desktop.png";
            prep-cmd = [
              {
                do = "SUNSHINE_CLIENT_WIDTH=1920 SUNSHINE_CLIENT_HEIGHT=1080 SUNSHINE_CLIENT_FPS=60 ${display} apply";
                undo = "${display} undo";
              }
            ];
          }
          {
            name = "Steam Big Picture";
            detached = [ "setsid steam steam://open/bigpicture" ];
            prep-cmd = [
              {
                do = "${display} apply";
                undo = "setsid steam steam://close/bigpicture; ${display} undo";
              }
            ];
            image-path = "steam.png";
          }
          {
            name = "WoW Forever";
            detached = [ "setsid ${display} launch" ];
            prep-cmd = [
              {
                do = "${display} wow-apply";
                undo = "${display} wow-undo";
              }
            ];
          }
        ];
      };
    };
  };
}
