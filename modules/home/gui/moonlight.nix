{
  config,
  lib,
  pkgs,
  ...
}:

with lib;
let
  cfg = config.modules.home.gui.moonlight;

  moonlight = "${pkgs.moonlight-qt}/bin/moonlight";
  mouseModeArg = if cfg.absoluteMouse then "--absolute-mouse" else "--no-absolute-mouse";
  lanProfileArgs = [
    "--resolution"
    cfg.resolution
    "--fps"
    (toString cfg.fps)
    "--bitrate"
    (toString cfg.bitrate)
    "--display-mode"
    "fullscreen"
    mouseModeArg
  ];
  uhdProfileArgs = [
    "--4K"
    "--fps"
    (toString cfg.fps)
    "--bitrate"
    (toString cfg.bitrate4k)
    "--display-mode"
    "fullscreen"
    mouseModeArg
  ];

  mkPair = pkgs.writeShellScriptBin "moonlight-${cfg.slug}-pair" ''
    host=${escapeShellArg cfg.host}
    exec ${moonlight} pair "$@" "$host"
  '';
  mkList = pkgs.writeShellScriptBin "moonlight-${cfg.slug}-list" ''
    host=${escapeShellArg cfg.host}
    exec ${moonlight} list "$@" "$host"
  '';
  mkDesktop = pkgs.writeShellScriptBin "moonlight-${cfg.slug}-desktop" ''
    host=${escapeShellArg cfg.host}
    exec ${moonlight} stream ${escapeShellArgs lanProfileArgs} "$@" "$host" Desktop
  '';
  mkDesktop4k = pkgs.writeShellScriptBin "moonlight-${cfg.slug}-desktop-4k" ''
    host=${escapeShellArg cfg.host}
    exec ${moonlight} stream ${escapeShellArgs uhdProfileArgs} "$@" "$host" Desktop
  '';
in
{
  options.modules.home.gui.moonlight = {
    enable = mkEnableOption "Moonlight game streaming client for a Sunshine host";

    host = mkOption {
      type = types.str;
      default = "omega.cat-vimba.ts.net";
      description = "Sunshine host passed to the moonlight CLI.";
    };

    slug = mkOption {
      type = types.str;
      default = "omega";
      description = "Suffix used for launcher command names and desktop entry IDs.";
    };

    label = mkOption {
      type = types.str;
      default = "Omega";
      description = "Host name shown in the desktop entry labels.";
    };

    resolution = mkOption {
      type = types.str;
      default = "2560x1600";
      description = "Client resolution for the standard desktop launcher.";
    };

    fps = mkOption {
      type = types.ints.positive;
      default = 120;
      description = "Stream frame rate.";
    };

    absoluteMouse = mkOption {
      type = types.bool;
      default = true;
      description = ''
        Use Moonlight's remote-desktop absolute mouse mode. This maps the
        pointer 1:1 instead of forwarding relative movement through the host's
        pointer acceleration, which feels far too fast for desktop streams.
      '';
    };

    bitrate = mkOption {
      type = types.ints.positive;
      default = 80000;
      description = "Bitrate in Kbps for the standard desktop launcher.";
    };

    bitrate4k = mkOption {
      type = types.ints.positive;
      default = 120000;
      description = "Bitrate in Kbps for the 4K desktop launcher.";
    };

    enable4k = mkOption {
      type = types.bool;
      default = true;
      description = "Install the 4K desktop launcher.";
    };
  };

  config = mkIf cfg.enable {
    home.packages =
      [
        pkgs.moonlight-qt
        mkPair
        mkList
        mkDesktop
      ]
      ++ optional cfg.enable4k mkDesktop4k;

    xdg.desktopEntries =
      {
        "moonlight-${cfg.slug}-desktop" = {
          name = "Moonlight ${cfg.label} Desktop (LAN)";
          exec = "moonlight-${cfg.slug}-desktop";
          icon = "moonlight";
          terminal = false;
          categories = [
            "Game"
            "Network"
          ];
        };
        "moonlight-${cfg.slug}-pair" = {
          name = "Moonlight Pair ${cfg.label}";
          exec = "moonlight-${cfg.slug}-pair";
          icon = "moonlight";
          terminal = true;
          categories = [
            "Game"
            "Network"
          ];
        };
      }
      // optionalAttrs cfg.enable4k {
        "moonlight-${cfg.slug}-desktop-4k" = {
          name = "Moonlight ${cfg.label} Desktop (4K LAN)";
          exec = "moonlight-${cfg.slug}-desktop-4k";
          icon = "moonlight";
          terminal = false;
          categories = [
            "Game"
            "Network"
          ];
        };
      };
  };
}
