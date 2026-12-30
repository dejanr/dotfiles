{
  config,
  pkgs,
  ...
}:

{
  imports = [
    ./hardware-configuration.nix
    ../../modules/ci/tailnet-caches.nix
  ];

  hardware.bluetooth.settings.General.FastConnectable = true;

  systemd.services."lg-tv-input@" = {
    description = "Switch LG TV input to %i";
    after = [ "network-online.target" ];
    wants = [ "network-online.target" ];
    unitConfig = {
      StartLimitBurst = 8;
      StartLimitIntervalSec = "30s";
    };
    serviceConfig = {
      Type = "oneshot";
      Restart = "no";
      TimeoutStartSec = "150s";
      StateDirectory = "lg-tv-input";
      StateDirectoryMode = "0700";
      Environment = "LG_TV_INPUT_KEY_FILE=/var/lib/lg-tv-input/client-key.json";
      ExecStart = "${pkgs.lg-tv-input}/bin/lg-tv-input --host 192.168.1.178 %i";
    };
  };

  environment.systemPackages = [
    pkgs.lg-tv-input
  ];

  # sst.dev
  programs.nix-ld.enable = true;
  programs.nix-ld.libraries = with pkgs; [
    bun
  ];
  programs.mosh.enable = true;

  programs._1password.enable = true;
  programs._1password-gui = {
    enable = true;
    polkitPolicyOwners = [ "dejanr" ];
  };

  programs.ssh.extraConfig = ''
    Host dsn-gw
        Hostname gw.dsn.orora.tech
        Port 30100
        User dejan.ranisavljevic
        IdentityFile /home/dejanr/.ssh/id_ed25519_old
    Host nix-cache
        User nix-cache
        Hostname iron-nugget.srv.orora.tech
        Port 22222
        ProxyJump dsn-gw
        IdentityFile /home/dejanr/.ssh/id_ed25519
    Host dejli
        Hostname dejli
        User dejanr
  '';

  services = {
    displayManager.autoLogin.user = "dejanr";
    flatpak.enable = true;

    udev.extraRules = ''
      ACTION=="add", SUBSYSTEM=="usb", ENV{DEVTYPE}=="usb_device", ATTR{idVendor}=="1209", ATTR{idProduct}=="2303", RUN+="${config.systemd.package}/bin/systemctl --no-block start lg-tv-input@HDMI_1.service"
      ACTION=="remove", SUBSYSTEM=="usb", ENV{DEVTYPE}=="usb_device", ENV{PRODUCT}=="1209/2303/*", RUN+="${config.systemd.package}/bin/systemctl --no-block start lg-tv-input@HDMI_3.service"
    '';

    openssh = {
      openFirewall = false;
      settings = {
        AllowUsers = [ "dejanr" ];
      };
    };

    caddy = {
      enable = true;
      globalConfig = ''
        http_port 43080
      '';
    };

    tailscale = {
      enable = true;
      openFirewall = true;
      useRoutingFeatures = "both";
      extraUpFlags = [ "--ssh" ];
      extraSetFlags = [ "--advertise-exit-node" ];
    };
  };

  systemd.services.flatpak-repo = {
    wantedBy = [ "multi-user.target" ];
    wants = [ "network-online.target" ];
    after = [ "network-online.target" ];
    path = [ pkgs.flatpak ];
    unitConfig = {
      StartLimitIntervalSec = 300;
      StartLimitBurst = 12;
    };
    serviceConfig = {
      Type = "oneshot";
      Restart = "on-failure";
      RestartSec = 5;
    };
    script = ''
      flatpak remotes --columns=name | grep -qx flathub ||
        flatpak remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
    '';
  };

  networking.hosts = {
    "100.77.205.71" = [
      "dejli.framework"
      "dejan.ranisavljevic.framework"
      "roam.framework"
    ];
  };

  networking.firewall.allowedTCPPorts = [ 22000 ];
  networking.firewall.allowedUDPPorts = [
    22000
    21027
  ];

  networking.firewall.interfaces.tailscale0 = {
    allowedTCPPorts = [
      22
      8181
      47984
      47989
      47990
      48010
    ];
    allowedUDPPorts = [
      47998
      47999
      48000
      48002
      48010
    ];
  };

  services.pipewire.wireplumber.extraConfig."10-default-audio" = {
    "monitor.alsa.rules" = [
      {
        matches = [
          { "node.name" = "alsa_input.usb-R__DE_R__DE_VideoMic_Me-C__A37AFAC5-00.mono-fallback"; }
        ];
        actions.update-props = {
          "priority.session" = 2500;
          "priority.driver" = 2500;
        };
      }
      {
        matches = [
          { "node.name" = "alsa_output.pci-0000_0d_00.1.hdmi-stereo-extra3"; }
        ];
        actions.update-props."priority.session" = 1400;
      }
      {
        matches = [
          { "node.name" = "alsa_output.usb-R__DE_R__DE_VideoMic_Me-C__A37AFAC5-00.analog-stereo"; }
        ];
        actions.update-props."node.disabled" = true;
      }
    ];
  };

  modules.ci.attic = {
    enable = true;
    hostname = "omega.cat-vimba.ts.net";
    httpsPort = 8444;
  };

  modules.nixos = {
    roles = {
      ctf.enable = true;
      dev.enable = true;
      dejli-dev = {
        enable = true;
        devUrl = "https://dejli.omega";
        cookieDomain = ".dejli.omega";
        tailscaleServe = false;
        bindAddress = "100.76.1.33";
      };
      pi-roam = {
        enable = true;
        bindAddress = "100.76.1.33";
      };
      i3.enable = true;
      desktop.enable = true;
      games.enable = true;
      multimedia.enable = true;
      services.enable = true;
      sunshine = {
        enable = true;
        csrfAllowedOrigins = [
          "https://omega.cat-vimba.ts.net:47990"
          "https://100.76.1.33:47990"
          "https://omega:47990"
        ];
      };
      virtualisation.enable = true;

      ci-vm = {
        enable = true;
        vcpus = 32;
        memoryMiB = 32 * 1024;
        cacheRelayAddress = "100.77.205.71";
        cacheRelayPort = 8444;
      };
    };
  };

  users.users.dejanr.linger = true;
  users.users.dejanr.extraGroups = [
    "gamemode"
    "render"
  ];

  users.users.dejanr.openssh.authorizedKeys.keys = [
    "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJUqC/zpHXN8XkBVnvxG5oJyXqoKSvdXhNP7xyj1JvCA iphone"

  ];
}
