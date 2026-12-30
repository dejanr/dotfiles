{
  inputs,
  pkgs,
  ...
}:

{
  imports = [
    ./hardware-configuration.nix
    ../../modules/ci/tailnet-caches.nix
  ];

  # Plain Aurora installed machine: the Aurora modules default, image and
  # installed are imported by the flake. Machine layout and filesystems live in
  # hardware-configuration.nix, matching the other hosts.
  aurora.desktop = "minimal";

  hardware.bluetooth.settings.General.FastConnectable = true;

  # sst.dev
  programs.nix-ld.enable = true;
  programs.nix-ld.libraries = with pkgs; [
    bun
  ];
  programs.mosh.enable = true;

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
    libinput.touchpad.accelSpeed = "0.45";

    openssh.settings.AllowUsers = [ "dejanr" ];

    tailscale = {
      openFirewall = true;
      extraSetFlags = [ "--advertise-exit-node" ];
    };
  };

  systemd.services.aurora-notch = {
    description = "Hide the camera notch from the desktop";
    wantedBy = [ "display-manager.service" ];
    before = [ "display-manager.service" ];
    serviceConfig = {
      Type = "oneshot";
      RemainAfterExit = true;
    };
    script = ''
      for f in /sys/class/drm/card*-eDP-*/notch; do
        if [ -e "$f" ]; then echo hidden > "$f"; fi
      done
    '';
  };

  # NetworkManager-wait-online returns before Wi-Fi associates, so retry until
  # the flathub remote exists instead of failing on the first offline boot.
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

  zramSwap = {
    enable = true;
    algorithm = "zstd";
    memoryPercent = 25;
  };

  networking.firewall = {
    allowedTCPPorts = [ 22000 ];
    allowedUDPPorts = [
      22000
      21027
    ];
    interfaces.tailscale0.allowedTCPPorts = [ 22 ];
  };

  services.pipewire.wireplumber.extraConfig = {
    "10-default-source" = {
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
      ];
    };

    "10-default-sink" = {
      "monitor.alsa.rules" = [
        {
          matches = [
            { "node.name" = "alsa_output.pci-0000_c2_00.1.hdmi-stereo-extra1"; }
          ];
          actions.update-props."priority.session" = 3000;
        }
      ];
    };
  };

  modules.ci.attic = {
    enable = true;
    hostname = "theory.cat-vimba.ts.net";
    httpsPort = 8444;
  };

  modules.nixos = {
    roles = {
      hosts.enable = true;
      ctf.enable = true;
      dev.enable = true;
      i3 = {
        enable = true;
        mbpBrowserKey = true;
      };
      desktop.enable = true;
      games.enable = true;
      multimedia.enable = true;
      services.enable = true;
    };
  };

  # The Aurora installer stores the owner password hash outside the Nix store
  # (see /etc/nixos/owner.nix). Keep pointing at it so the account is created
  # with a usable password after the dotfiles host takes over.
  users.users.dejanr.hashedPasswordFile = "/var/lib/aurora/owner-password.hash";

  users.users.dejanr.linger = true;
  users.users.dejanr.extraGroups = [
    "gamemode"
    "render"
  ];
}
