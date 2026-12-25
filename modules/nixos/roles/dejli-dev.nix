{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.nixos.roles.dejli-dev;
  hostPort = lib.head (lib.splitString "/" (lib.last (lib.splitString "://" cfg.devUrl)));
  devHost = lib.head (lib.splitString ":" hostPort);
  portMatch = builtins.match "https?://[^/]+:([0-9]+).*" cfg.devUrl;
  devPort = if portMatch == null then "443" else lib.head portMatch;
  tailscale = lib.getExe' config.services.tailscale.package "tailscale";
in
{
  options.modules.nixos.roles.dejli-dev = {
    enable = lib.mkEnableOption "dejli local development Tailscale integration";

    devUrl = lib.mkOption {
      type = lib.types.str;
      default = "https://dej.li.dev";
      description = "URL used to reach local dejli development";
    };
  };

  config = lib.mkIf cfg.enable {
    environment.variables = {
      DEJLI_DEV_URL = cfg.devUrl;
      DEJLI_API_BASE_URL = cfg.devUrl;
      BASE_URL = cfg.devUrl;
      FRONTEND_URL = cfg.devUrl;
      COOKIE_DOMAIN = "";
      HMR_PROTOCOL = "wss";
      HMR_HOST = devHost;
      HMR_CLIENT_PORT = devPort;
    };

    services.caddy.virtualHosts = {
      "http://:18080" = {
        extraConfig = ''
          handle /swagger {
            redir /swagger/ 308
          }
          handle_path /swagger/* {
            reverse_proxy localhost:43104
          }
          handle /api/swagger.json {
            reverse_proxy localhost:43104
          }
          handle /auth/swagger.json {
            reverse_proxy localhost:43104
          }
          handle /auth/* {
            reverse_proxy localhost:43101
          }
          handle /api/* {
            reverse_proxy localhost:43102
          }
          handle {
            reverse_proxy localhost:43100
          }
        '';
      };
      "http://:18081" = {
        extraConfig = ''
          redir https://{http.request.host}{http.request.uri} 308
        '';
      };
    };

    systemd.services.dejli-tailscale-serve = {
      description = "Serve local dejli dev stack over Tailscale";
      wantedBy = [ "multi-user.target" ];
      wants = [
        "tailscaled.service"
        "caddy.service"
      ];
      after = [
        "tailscaled.service"
        "caddy.service"
      ];
      serviceConfig = {
        Type = "oneshot";
        RemainAfterExit = true;
        ExecStart = "${pkgs.writeShellScript "dejli-tailscale-serve" ''
          set -eu
          serve() {
            i=0
            until "$@"; do
              i=$((i + 1))
              if [ "$i" -ge 60 ]; then
                echo "tailscale serve failed after 60 attempts: $*" >&2
                exit 1
              fi
              sleep 2
            done
          }
          serve ${tailscale} serve --bg --yes --https=${devPort} --set-path=/ http://127.0.0.1:18080
          serve ${tailscale} serve --bg --yes --http=80 --set-path=/ http://127.0.0.1:18081
        ''}";
      };
    };
  };
}
