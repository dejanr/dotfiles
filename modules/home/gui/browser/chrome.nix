{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.gui.browser.chrome;
  envPrefix = lib.optionalString (cfg.environment != { }) (
    "env "
    + lib.concatStringsSep " " (
      lib.mapAttrsToList (name: value: "${name}=${lib.escapeShellArg value}") cfg.environment
    )
    + " "
  );
  launcher =
    profile:
    pkgs.writeShellScriptBin "chrome-${lib.toLower profile}" ''
      scale_args=()
      case "''${GDK_SCALE:-}" in
        ""|0|1) ;;
        *) scale_args=("--force-device-scale-factor=$GDK_SCALE") ;;
      esac
      exec ${envPrefix}${lib.getExe cfg.package} \
        --user-data-dir="''${XDG_DATA_HOME:-$HOME/.local/share}/chrome-profiles/${profile}" \
        --class=chrome-${lib.toLower profile} \
        --no-first-run \
        --no-default-browser-check \
        ${lib.escapeShellArgs cfg.extraFlags} \
        "''${scale_args[@]}" \
        "$@"
    '';
  personal = launcher "Personal";
  work = launcher "Work";
  mimeTypes = [
    "text/html"
    "text/xml"
    "application/xhtml+xml"
    "x-scheme-handler/http"
    "x-scheme-handler/https"
    "x-scheme-handler/about"
    "x-scheme-handler/unknown"
  ];
  desktopEntry = profile: package: {
    name = "Google Chrome (${profile})";
    genericName = "Web Browser";
    exec = "${lib.getExe package} %U";
    icon = "google-chrome";
    terminal = false;
    categories = [
      "Network"
      "WebBrowser"
    ];
    mimeType = mimeTypes;
    settings.StartupWMClass = "chrome-${lib.toLower profile}";
  };
in
{
  options.modules.home.gui.browser.chrome = {
    enable = lib.mkEnableOption "Google Chrome with separate Personal and Work profiles";
    package = lib.mkPackageOption pkgs "google-chrome" { };

    extraFlags = lib.mkOption {
      type = lib.types.listOf lib.types.str;
      default = [ ];
      description = "Extra command-line flags passed to the Chrome launchers.";
    };

    environment = lib.mkOption {
      type = lib.types.attrsOf lib.types.str;
      default = { };
      description = "Environment variables set for the Chrome launchers.";
    };
  };

  config = lib.mkIf cfg.enable {
    home.packages = [
      cfg.package
      personal
      work
    ];
    home.sessionVariables.BROWSER = lib.getExe personal;

    xdg.mimeApps = {
      enable = true;
      defaultApplications = lib.genAttrs mimeTypes (_: "chrome-personal.desktop");
    };
    xdg.desktopEntries = {
      chrome-personal = desktopEntry "Personal" personal;
      chrome-work = desktopEntry "Work" work;
    };
  };
}
