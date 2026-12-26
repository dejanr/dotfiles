{
  lib,
  pkgs,
  ...
}:

let
  username = "d509506";
in
{
  imports = [
    ../ca-trust.nix
    ./ci.nix
  ];

  security.pki.certificateFiles = [ ../../certs/caddy-local-root.crt ];

  system.activationScripts.postActivation.text = lib.mkAfter ''
    if ! grep -q "dejli.framework" /etc/hosts; then
      cat >> /etc/hosts <<'EOF'

    # dejli dev origins
    100.77.205.71 dejli.framework dejan.ranisavljevic.framework roam.dejli.framework
    100.76.1.33 dejli.omega dejan.ranisavljevic.omega roam.dejli.omega
    EOF
      dscacheutil -flushcache
      killall -HUP mDNSResponder || true
    fi
    if ! security find-certificate -a -c "Caddy Local Authority - 2026 ECC Root" /Library/Keychains/System.keychain >/dev/null 2>&1; then
      security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain ${../../certs/caddy-local-root.crt}
    fi
  '';

  nix = {
    enable = false;
    settings = {
      allowed-users = [ username ];
      trusted-users = [
        username
        "root"
      ];

      substituters = [
        "https://cache.nixos.org"
      ];
      trusted-public-keys = [
        "cache.nixos.org-1:6NCHdD59X431o0gWypbMrAURkbJ16ZPMQFGspcDShjY="
      ];
    };

    gc = {
      interval = {
        Weekday = 0;
        Hour = 0;
        Minute = 0;
      };
      options = "--delete-older-than 7d";
    };

    extraOptions = ''
      experimental-features = nix-command flakes
      keep-outputs = true
      keep-derivations = true
    '';
  };

  nixpkgs = {
    config = {
      allowUnfree = true;
      allowBroken = true;
      allowUnsupportedSystem = true;
      android_sdk.accept_license = true;
      permittedInsecurePackages = [ ];
    };
  };

  environment.variables = {
    GOPATH = "$HOME/go";
    XDG_DATA_HOME = "$HOME/.local/share";
    PASSWORD_STORE_DIR = "$HOME/.local/share/password-store";
    ZK_NOTEBOOK_DIR = "$HOME/stuff/notes/";
    EDITOR = "nvim";
    DIRENV_LOG_FORMAT = "";
  };

  programs.zsh.enable = true;
}
