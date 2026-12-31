{
  inputs,
  pkgs,
  ...
}:
let
  airpodsDevicePath =
    "/org/bluez/hci0/dev_" + builtins.replaceStrings [ ":" ] [ "_" ] "EC:E9:D2:2E:33:96";
  airpodsBlock = pkgs.writeShellScript "i3blocks-airpods" ''
    #!/usr/bin/env bash

    DEVICE_PATH="${airpodsDevicePath}"
    BUSCTL="${pkgs.systemd}/bin/busctl"
    NOTIFY_SEND="${pkgs.libnotify}/bin/notify-send"
    WPCTL="${pkgs.wireplumber}/bin/wpctl"

    is_connected() {
      [[ $("$BUSCTL" --system get-property org.bluez "$DEVICE_PATH" org.bluez.Device1 Connected 2>/dev/null) == "b true" ]]
    }

    set_default_sink() {
      local sink_id
      sink_id=$("$WPCTL" status 2>/dev/null | sed -n '/Sinks:/,/Sources:/p' | grep -i 'airpods' | grep -oE '[0-9]+' | head -n1)
      if [[ -n $sink_id ]]; then
        "$WPCTL" set-default "$sink_id" >/dev/null 2>&1 || true
      fi
    }

    connect_airpods() {
      local attempt
      for attempt in 1 2 3; do
        if "$BUSCTL" --system call org.bluez "$DEVICE_PATH" org.bluez.Device1 Connect >/dev/null 2>&1 && is_connected; then
          set_default_sink
          "$NOTIFY_SEND" -a i3blocks "AirPods" "Connected"
          return
        fi
        sleep 1
      done
      "$NOTIFY_SEND" -a i3blocks "AirPods" "Could not connect"
    }

    disconnect_airpods() {
      "$BUSCTL" --system call org.bluez "$DEVICE_PATH" org.bluez.Device1 Disconnect >/dev/null 2>&1 || true
      "$NOTIFY_SEND" -a i3blocks "AirPods" "Disconnected"
    }

    if [[ -v BLOCK_BUTTON ]]; then
      case $BLOCK_BUTTON in
        1)
          if is_connected; then
            disconnect_airpods
          else
            connect_airpods
          fi
          ;;
        3)
          if is_connected; then
            disconnect_airpods
          fi
          ;;
      esac
    fi

    if is_connected; then
      color='${pkgs.colors.green}'
    else
      color='${pkgs.colors.foreground}'
    fi
    printf ' airpods\nairpods\n%s\n' "$color"
  '';
in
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

  systemd.tmpfiles.rules = [
    "d /var/lib/aurora-stub 0755 root root - -"
    "f /var/lib/aurora-stub/offer-deferred 0644 root root - forever"
  ];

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

  modules.nixos = {
    roles = {
      hosts.enable = true;
      ctf.enable = true;
      dev.enable = true;
      i3 = {
        enable = true;
        mbpBrowserKey = true;
        enableJoyconGamepad = false;
        enableBattery = true;
        i3blocksPrependConfig = ''
          [airpods]
          interval=5
          command=${airpodsBlock}
          label= 
        '';
      };
      desktop = {
        enable = true;
        openscad.enable = false;
      };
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
