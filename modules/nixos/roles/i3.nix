{
  config,
  lib,
  pkgs,
  ...
}:

with lib;
let
  cfg = config.modules.nixos.roles.i3;
  browser = config.home-manager.users.dejanr.modules.home.gui.browser;
  desktop = config.home-manager.users.dejanr.modules.home.gui.desktop;
  i3Config = pkgs.i3-config.override {
    useDejliBrowser = browser.dejli-browser.enable && !browser.chrome.enable;
    mbpBrowserKey = cfg.mbpBrowserKey;
  };
  i3blocks = pkgs.i3blocks.override {
    enableJoyconGamepad = cfg.enableJoyconGamepad;
    enableBattery = cfg.enableBattery;
    prependConfig = cfg.i3blocksPrependConfig;
    extraConfig = cfg.i3blocksExtraConfig;
  };
  gtk2-theme = import ../../../utils/gtk2Theme.nix {
    theme = {
      package = pkgs.arc-theme;
      name = "Materia";
    };
    icons = {
      package = pkgs.arc-icon-theme;
      name = "Materia";
    };
  };
in
{
  imports = [ gtk2-theme ];

  options.modules.nixos.roles.i3 = {
    enable = mkEnableOption "i3 window manager system integration";
    mbpBrowserKey = mkEnableOption "using $mod+L to focus the browser address bar instead of focusing right";
    enableJoyconGamepad = mkOption {
      type = types.bool;
      default = true;
      description = "Show the Joy-Con gamepad block in i3blocks.";
    };
    enableBattery = mkOption {
      type = types.bool;
      default = false;
      description = "Show the battery block before the date in i3blocks.";
    };
    i3blocksPrependConfig = mkOption {
      type = types.lines;
      default = "";
      description = "Additional i3blocks configuration prepended before the shared blocks.";
    };
    i3blocksExtraConfig = mkOption {
      type = types.lines;
      default = "";
      description = "Additional i3blocks configuration appended to the shared blocks.";
    };
  };

  config = mkIf cfg.enable {

    home-manager.users.dejanr.xdg.configFile."rofi/config.rasi".text = ''
      configuration {
        dpi: ${toString desktop.dpi};
      }
    '';



    xdg.portal = {
      enable = true;
      extraPortals = [
        pkgs.xdg-desktop-portal-gtk
        pkgs.xdg-desktop-portal-termfilechooser
      ];
      xdgOpenUsePortal = true;
      config.common = {
        default = "*";
        "org.freedesktop.impl.portal.ScreenCast" = "gtk";
        "org.freedesktop.impl.portal.RemoteDesktop" = "gtk";
      };
    };

    # Compositor for vsync, no tearing, and better rendering
    services.picom = {
      enable = true;
      # Mesa 26's GLX/EGL paths black-screen GFX12 (RX 9000) GPUs.
      backend = "xrender";
      vSync = true;
      settings = {
        use-damage = true;
        unredir-if-possible = false;
        # Disable effects for speed
        shadow = false;
        fading = false;
        blur.method = "none";
      };
    };

    environment.systemPackages = with pkgs; [
      wm-lock
      xss-lock
      wm-browser-key
      wm-wallpaper
      wm-workspace

      playerctl # XF86AudioPlay/Pause/Next/Prev in the i3 config
      brightnessctl # XF86MonBrightnessDown/Up in the i3 config

      rofi # for app launcher
      rofi-menugen # Generates menu based applications using rofi
      feh # for background image
      polybar # status bar
      xdotool # inspect window title
      util-macros
      xcursorgen
      dex
      xcursor-themes
      xrdb
      xsetroot
      xbacklight
      sound-theme-freedesktop
      dunst # notifications
      i3minator # i3 project manager
      i3Config
      i3blocks
      i3lock-fancy
      xscreensaver # screensaver
      thunar # file amanger
      thunar-volman
      thunar-archive-plugin
      xfce4-screenshooter
      ristretto # A fast and lightweight picture-viewer for the Xfce desktop environment
      tumbler # A D-Bus thumbnailer service
      xfce4-icon-theme # Icons for Xfce
      xfconf # Simple client-server configuration storage and query system for Xfce
      vte
      gnome-themes-extra
      gnome-settings-daemon # makes DPI scaling, fonts and GTK settings come active.
      dconf
      lxappearance # configure theme

      libx11
      libxinerama
      xev
      xkill
      xmessage

      networkmanagerapplet # NetworkManager control applet for GNOME

      pragmatapro

      # theme
      arc-icon-theme
      arc-theme
      capitaine-cursors
      numix-icon-theme
      papirus-icon-theme
      arc-icon-theme

      # dejli
      dejli-audio
      dejli-gif
      dejli-screenshot
    ];

    services.udev.packages = [ pkgs.brightnessctl ];

    services.libinput = {
      enable = true;
      mouse = {
        tapping = false;
      };
      touchpad = {
        tapping = false;
        disableWhileTyping = true;
        naturalScrolling = true;
        middleEmulation = true;
      };
    };

    services.displayManager = {
      defaultSession = "none+i3";
    };

    services.xserver = {
      enable = true;
      autorun = true;

      windowManager = {
        i3 = {
          enable = true;
          package = pkgs.i3;
          configFile = "${i3Config}/config";

          extraSessionCommands = ''
            export XDG_CURRENT_DESKTOP=i3

            . ${config.home-manager.users.dejanr.home.profileDirectory}/etc/profile.d/hm-session-vars.sh

            # Import X11 environment into systemd user session
            ${pkgs.systemd}/bin/systemctl --user import-environment DISPLAY XAUTHORITY XDG_CURRENT_DESKTOP
            ${pkgs.dbus}/bin/dbus-update-activation-environment --systemd DISPLAY XAUTHORITY XDG_CURRENT_DESKTOP

            ${pkgs.xrdb}/bin/xrdb -merge ~/.Xresources
            ${pkgs.xrdb}/bin/xrdb -merge /etc/X11/Xresources
            ${pkgs.xsetroot}/bin/xsetroot -xcf ${desktop.cursorPackage}/share/icons/${desktop.cursorTheme}/cursors/left_ptr ${toString desktop.cursorSize}
            ${pkgs.xsettingsd}/bin/xsettingsd &

            ${pkgs.dex}/bin/dex --autostart --environment i3 &
            ${pkgs.wm-wallpaper}/bin/wm-wallpaper &
            # Lock on lid-close/suspend before sleep via logind PrepareForSleep.
            ${pkgs.xss-lock}/bin/xss-lock -l ${pkgs.wm-lock}/bin/wm-lock &
            ${pkgs.dunst}/bin/dunst &
            ${pkgs.tailscale-systray}/bin/tailscale-systray &
            ${pkgs.networkmanagerapplet}/bin/nm-applet &
          '';
        };
      };

      desktopManager = {
        xterm.enable = false;
      };

      displayManager = {
        lightdm = {
          enable = true;
          greeters.gtk.theme.package = pkgs.arc-theme;
          greeters.gtk.theme.name = "Arc-Dark";
          greeters.gtk.iconTheme.name = "Arc";
          greeters.gtk.iconTheme.package = pkgs.arc-icon-theme;
          greeters.gtk.cursorTheme.name = "Capitaine Cursors - White";
          greeters.gtk.cursorTheme.package = pkgs.capitaine-cursors;

          background = pkgs.fetchurl {
            url = "https://w.wallhaven.cc/full/wq/wallhaven-wqery6.jpg";
            sha256 = "0d5416glma4l2sksxszddd6iqchng85j2gf9vc10y14g07cgayg0";
          };

          greeters.gtk.extraConfig = ''
            indicators = ~spacer
            font-name = PragmataPro 12
            xft-antialias=true
            xft-dpi=${toString desktop.dpi}
            xft-hintstyle=hintfull
            xft-rgba=none
          '';
        };
      };

      xkb.options = "terminate:ctrl_alt_bksp, ctrl:nocaps";
    };
  };
}
