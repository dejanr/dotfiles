{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.nixos.roles.dejli-dev;
  hostName = config.networking.hostName;
  hostPort = lib.head (lib.splitString "/" (lib.last (lib.splitString "://" cfg.devUrl)));
  devHost = lib.head (lib.splitString ":" hostPort);
  portMatch = builtins.match "https?://[^/]+:([0-9]+).*" cfg.devUrl;
  devPort = if portMatch == null then "443" else lib.head portMatch;
  tailscale = lib.getExe' config.services.tailscale.package "tailscale";
  personalHost = "dejan.ranisavljevic.${hostName}";
  roamHost = "roam.${devHost}";
  bindDirective = lib.optionalString (cfg.bindAddress != null) "bind ${cfg.bindAddress}";
  stackRoutes = ''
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
  stackSite = ''
    ${bindDirective}
    tls internal
    ${lib.optionalString (cfg.roamUrl != null) ''
      handle /roam {
        redir ${cfg.roamUrl}/ 302
      }
    ''}
    ${stackRoutes}
  '';
  httpsSite = extra: ''
    ${bindDirective}
    tls internal
    ${extra}
  '';
  redirectSite = ''
    ${bindDirective}
    redir https://{http.request.host}{http.request.uri} 308
  '';
in
{
  options.modules.nixos.roles.dejli-dev = {
    enable = lib.mkEnableOption "dejli local development Tailscale integration";

    devUrl = lib.mkOption {
      type = lib.types.str;
      default = "https://dej.li.dev";
      description = "URL used to reach local dejli development";
    };

    cookieDomain = lib.mkOption {
      type = lib.types.str;
      default = "";
      description = "Cookie domain for local auth cookies; empty for host-only cookies.";
    };

    roamUrl = lib.mkOption {
      type = lib.types.nullOr lib.types.str;
      default = null;
      description = "Public Roam URL and auth return origin for local Pi Roam.";
    };

    roamUpstream = lib.mkOption {
      type = lib.types.str;
      default = "127.0.0.1:8799";
      description = "Local Pi Roam server address proxied at roam.<dev host>.";
    };

    tailscaleServe = lib.mkOption {
      type = lib.types.bool;
      default = true;
      description = "Serve the dev stack on the node's Tailscale hostname through tailscale serve.";
    };

    bindAddress = lib.mkOption {
      type = lib.types.nullOr lib.types.str;
      default = null;
      description = "Address Caddy binds to and /etc/hosts points dev names at (for example the Tailscale IPv4).";
    };
  };

  config = lib.mkIf cfg.enable {
    environment.variables = {
      DEJLI_DEV_URL = cfg.devUrl;
      DEJLI_API_BASE_URL = cfg.devUrl;
      BASE_URL = cfg.devUrl;
      FRONTEND_URL = cfg.devUrl;
      COOKIE_DOMAIN = cfg.cookieDomain;
      HMR_PROTOCOL = "wss";
      HMR_HOST = devHost;
      HMR_CLIENT_PORT = devPort;
    }
    // lib.optionalAttrs (cfg.roamUrl != null) {
      ROAM_URL = cfg.roamUrl;
    };

    networking.hosts = lib.optionalAttrs (cfg.bindAddress != null) {
      ${cfg.bindAddress} = [
        devHost
        personalHost
        roamHost
      ];
    };

    services.caddy.virtualHosts = {
      "http://:18080" = {
        extraConfig = stackRoutes;
      };
      "http://:18081" = {
        extraConfig = ''
          redir https://{http.request.host}{http.request.uri} 308
        '';
      };
    }
    // lib.optionalAttrs (!cfg.tailscaleServe) {
      "https://${devHost}" = {
        extraConfig = stackSite;
      };
      "https://${personalHost}" = {
        extraConfig = httpsSite "reverse_proxy localhost:43103";
      };
      "https://${roamHost}" = {
        extraConfig = httpsSite ''
          reverse_proxy ${cfg.roamUpstream} {
            flush_interval -1
          }
        '';
      };
      "http://${devHost}:80" = {
        extraConfig = redirectSite;
      };
      "http://${personalHost}:80" = {
        extraConfig = redirectSite;
      };
      "http://${roamHost}:80" = {
        extraConfig = redirectSite;
      };
    };

    systemd.services.dejli-tailscale-serve = lib.mkIf cfg.tailscaleServe {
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
