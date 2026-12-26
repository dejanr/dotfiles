{
  config,
  lib,
  ...
}:

let
  cfg = config.modules.nixos.roles.pi-roam;
  host = "roam.${config.networking.hostName}";
  bindDirective = lib.optionalString (cfg.bindAddress != null) "bind ${cfg.bindAddress}";
in
{
  options.modules.nixos.roles.pi-roam = {
    enable = lib.mkEnableOption "Pi Roam reverse proxy for this host";

    bindAddress = lib.mkOption {
      type = lib.types.nullOr lib.types.str;
      default = null;
      description = "Address Caddy binds to and /etc/hosts points roam.<host> at.";
    };

    upstream = lib.mkOption {
      type = lib.types.str;
      default = "127.0.0.1:8799";
      description = "Local Pi Roam server address.";
    };
  };

  config = lib.mkIf cfg.enable {
    networking.hosts = lib.optionalAttrs (cfg.bindAddress != null) {
      ${cfg.bindAddress} = [ host ];
    };

    services.caddy.virtualHosts = {
      "https://${host}" = {
        extraConfig = ''
          ${bindDirective}
          tls internal
          reverse_proxy ${cfg.upstream} {
            flush_interval -1
          }
        '';
      };
      "http://${host}:80" = {
        extraConfig = ''
          ${bindDirective}
          redir https://{http.request.host}{http.request.uri} 308
        '';
      };
    };
  };
}
