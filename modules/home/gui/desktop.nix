{
  pkgs,
  lib,
  config,
  ...
}:

with lib;
let
  cfg = config.modules.home.gui.desktop;

  teamsForLinux = pkgs.teams-for-linux.overrideAttrs (old: {
    postPatch = (old.postPatch or "") + ''
      ${pkgs.jq}/bin/jq '.desktopName = "teams-for-linux.desktop"' package.json > package.json.tmp
      mv package.json.tmp package.json
    '';
  });

in
{
  options.modules.home.gui.desktop = {
    enable = mkEnableOption "desktop applications";

    dpi = mkOption {
      type = types.ints.positive;
      default = 98;
      description = ''
        Xft DPI advertised to X11 clients. Fonts, i3, rofi and Chromium scale
        from it. Set 192 on a 2x HiDPI panel and pair it with scale = 2 so GTK
        toolkits scale widgets without doubling font size.
      '';
    };

    scale = mkOption {
      type = types.ints.positive;
      default = 1;
      description = ''
        GTK window scale factor advertised through XSETTINGS. Set it to the
        HiDPI factor (for example 2 with dpi = 192) so GTK, Chromium and
        Electron apps do not apply the scaling twice.
      '';
    };

    cursorTheme = mkOption {
      type = types.str;
      default = "Adwaita";
      description = "Xcursor theme used by X11 and GTK applications.";
    };

    cursorPackage = mkOption {
      type = types.package;
      default = pkgs.adwaita-icon-theme;
      description = "Package providing the cursor theme named by cursorTheme.";
    };

    cursorSize = mkOption {
      type = types.ints.positive;
      default = cfg.dpi * 24 / 96;
      defaultText = literalExpression "dpi * 24 / 96";
      description = ''
        Cursor size in pixels. X11 cursor sizes are physical pixels and are not
        scaled by Xft.dpi, so the 24 px default grows with the DPI.
      '';
    };
  };

  config = mkIf cfg.enable {
    modules.home.gui.blender.enable = lib.mkDefault true;
    modules.apps.draw.enable = lib.mkDefault true;

    dconf.settings."org/gnome/desktop/interface".gtk-enable-primary-paste = true;

    xdg.mimeApps = {
      enable = true;
      defaultApplications."application/pdf" = "org.pwmt.zathura-pdf-mupdf.desktop";
    };

    home.file.".Xresources".text = ''
      Xft.dpi: ${toString cfg.dpi}
      Xft.antialias: true
      Xft.hinting: true
      Xft.hintstyle: hintfull
      Xft.rgba: none
      Xcursor.theme: ${cfg.cursorTheme}
      Xcursor.size: ${toString cfg.cursorSize}
    '';

    home.file.".icons/default/index.theme".text = ''
      [Icon Theme]
      Name=Default
      Inherits=${cfg.cursorTheme}
    '';

    home.sessionVariables = {
      XCURSOR_THEME = lib.mkDefault cfg.cursorTheme;
      XCURSOR_SIZE = lib.mkDefault (toString cfg.cursorSize);
    };

    gtk.cursorTheme = {
      package = cfg.cursorPackage;
      name = cfg.cursorTheme;
      size = cfg.cursorSize;
    };

    xdg.configFile."picom/picom.conf".text = ''
      # Mesa 26's GLX/EGL paths black-screen GFX12 (RX 9000) GPUs.
      backend = "xrender";
    '';

    # Keep GTK's font DPI at the unscaled value and let the window scale factor
    # do the doubling. Xft.dpi in .Xresources still covers non-GTK X11 apps.
    xdg.configFile."xsettingsd/xsettingsd.conf".text = ''
      Gdk/WindowScalingFactor ${toString cfg.scale}
      Gdk/UnscaledDPI ${toString (builtins.div (cfg.dpi * 1024) cfg.scale)}
      Xft/DPI ${toString (builtins.div (cfg.dpi * 1024) cfg.scale)}
      Gtk/CursorThemeName "${cfg.cursorTheme}"
      Gtk/CursorThemeSize ${toString cfg.cursorSize}
    '';

    home.packages = with pkgs; [
      acpi
      arandr
      axel
      caffeine-ng
      imv
      evince
      gimp
      grobi
      google-drive-ocamlfuse
      gtypist
      hfsprogs
      inkscape
      kazam
      lm_sensors
      magic-wormhole
      mutt
      newsboat
      pciutils
      pcmanfm

      powertop
      printrun
      qalculate-gtk
      scrot
      signal-desktop
      ifwifi
      wpa_supplicant
      prusa-slicer
      st
      sxiv
      tesseract
      thunderbird
      transmission_4-gtk
      usbutils
      unrar
      update-resolv-conf
      weechat
      xclip
      xsel
      xsettingsd
      zathura
      rmview
      teamsForLinux

      # Themes
      arc-icon-theme
      arc-theme
      adwaita-icon-theme

      freecad

      # OBS with plugins
      (wrapOBS {
        plugins = [
          obs-studio-plugins.obs-vintage-filter
          obs-studio-plugins.obs-pipewire-audio-capture
          obs-studio-plugins.obs-gradient-source
          obs-studio-plugins.obs-freeze-filter
          obs-studio-plugins.obs-composite-blur
          obs-studio-plugins.obs-backgroundremoval
          obs-studio-plugins.obs-3d-effect
          obs-studio-plugins.input-overlay
        ];
      })
    ];
  };
}
