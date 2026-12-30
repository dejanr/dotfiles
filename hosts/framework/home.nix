{
  config,
  pkgs,
  ...
}:

{
  imports = [ ../../modules/home/default.nix ];

  config.home.packages = with pkgs; [
    slack
    discord
    # poluted global pkgs by projects, fix those projects
    google-cloud-sdk
    pm2
  ];

  config.services.demo-it.enable = true;
  config.services.syncthing = {
    enable = true;
    overrideDevices = true;
    overrideFolders = true;
    settings = {
      devices.synology = {
        id = "HAVMQIE-3WREVQZ-QP7QXMO-OP353KV-275FFVH-2P3CX2D-SJZVMB2-3PL5EAP";
      };

      folders.obsidian = {
        path = "~/documents/notes/main";
        id = "data1";
        label = "Obsidian Main";
        devices = [ "synology" ];
      };

      options.urAccepted = -1;
    };
  };

  config.modules = {
    home.common.packages.enable = true;

    home.secrets.agenix.enable = true;

    home.gui.xdg = {
      enable = true;
      autostart."1password" = {
        name = "1Password";
        exec = "1password --silent";
      };
      disabledAutostartEntries = [
        "caffeine.desktop"
        "pulseaudio.desktop"
      ];
    };
    home.gui.desktop.enable = true;
    home.gui.audio-transcribe-subtitles.enable = true;
    home.gui.music = {
      enable = true;
      sync.enable = true;
    };
    home.gui.geforce-now.enable = true;
    home.gui.moonlight.enable = true;
    home.gui.browser.chrome.enable = true;
    home.gui.dms = {
      enable = true;
      sessionPreferences = {
        isLightMode = false;
        wallpaperPath = "${../../wallpapers/nightfox.jpg}";
        perModeWallpaper = false;
        perMonitorWallpaper = false;
        wallpaperCyclingEnabled = false;
      };
    };
    home.gui.niri = {
      enable = true;
      dejliDesktopExecutable = "${config.home.homeDirectory}/projects/dejli/frontend/desktop/src/target/release/dejli-desktop";
    };

    apps.kitty.enable = true;
    apps.ghostty.enable = true;
    apps.obsidian.enable = true;

    home.cli.direnv.enable = true;
    home.cli.git.enable = true;
    home.cli.hunk.enable = true;
    home.cli.tuicr.enable = true;
    home.cli.jira.enable = true;
    home.cli.dev.enable = true;
    home.cli.nixvim.enable = true;
    home.cli.rex.enable = true;
    home.cli.tmux.enable = true;
    home.cli.tmux.fileOpener.enable = true;
    home.cli.zsh.enable = true;
    home.cli.ps-kill.enable = true;
    home.cli.ssh.enable = true;
    home.cli.yazi.enable = true;
    home.cli.video-transcribe.enable = true;
    home.cli.pi-dev = {
      enable = true;
      providers.vllm.enable = true;
      providers.halogen.enable = true;
    };
    home.cli.pi-roam = {
      enable = true;
      publicHosts = [ "roam.framework" ];
    };

    home.cli.halogen = {
      enable = true;
      autoStart = false;
      contextSize = 262144;
      hfTokenFile = config.age.secrets.huggingface_api_key.path;
    };

    home.cli.llama-cpp = {
      enable = false;
      package = pkgs.framework-llama-cpp;
      gpuLayers = 999;
      flashAttention = true;
      noMmap = true;
    };
  };

  config.xdg.configFile."systemd/user/app-1password@autostart.service.d/graceful-shutdown.conf".text =
    ''
      [Service]
      KillMode=mixed
    '';

  config.services.cliphist = {
    enable = true;
    systemdTargets = [ "niri.service" ];
  };

  config.programs.dank-material-shell = import ./config/dms/preferences.nix;

  config.home.file."obsidian-syncthing-ignore" = {
    force = true;
    target = "${config.programs.obsidian.vaults.main.target}/.stignore";
    text = ''
      /.obsidian
      /reMarkable/.remarkable-sync-state.json
      (?d).DS_Store
    '';
  };

  config.home.stylix.theme = "catppuccin-mocha";
}
