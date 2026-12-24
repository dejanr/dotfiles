{
  config,
  lib,
  pkgs,
  ...
}:

with lib;
let
  cfg = config.modules.home.gui.sunshine;
  sunshineDisplay = pkgs.callPackage ./sunshine { };
in
{
  options.modules.home.gui.sunshine = {
    enable = mkEnableOption "Sunshine game streaming helpers";
  };

  config = mkIf cfg.enable {
    home.packages = [ sunshineDisplay ];

    xdg.desktopEntries.wow-forever = {
      name = "WoW Forever";
      exec = "${sunshineDisplay}/bin/sunshine-display local-launch";
      icon = "${./sunshine/wow-forever.png}";
      terminal = false;
      categories = [ "Game" ];
    };

    home.activation.wowForeverLauncher = lib.hm.dag.entryAfter [ "writeBoundary" ] ''
      $DRY_RUN_CMD install -Dm644 ${sunshineDisplay}/share/sunshine-display/launch-wowf.bat "$HOME/.local/share/Steam/steamapps/compatdata/3125386889/pfx/drive_c/launch-wowf.bat"
    '';

    systemd.user.services.sunshine-display-janitor = {
      Unit.Description = "Restore desktop state after Sunshine streaming sessions";
      Service = {
        ExecStart = "${sunshineDisplay}/bin/sunshine-display janitor";
        Restart = "always";
        RestartSec = 3;
      };
      Install.WantedBy = [ "default.target" ];
    };
  };
}
