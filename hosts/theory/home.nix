{
  config,
  pkgs,
  ...
}:
{
  imports = [ ../../modules/home/default.nix ];

  config.home.packages = with pkgs; [
    slacky
  ];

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

  # Theory uses Aurora's Nixpkgs 27.05 while the shared Home Manager and Nixvim
  # inputs target 26.11.
  config.home.enableNixpkgsReleaseCheck = false;
  config.programs.nixvim.version.enableNixpkgsReleaseCheck = false;

  # Retina panel: 3456x2234 on 345mm. X11 apps scale from Xft.dpi=192 while
  # GTK toolkits get 96 dpi with a 2x window scale factor from xsettingsd.
  config.modules.home.gui.desktop.dpi = 192;
  config.modules.home.gui.desktop.scale = 2;

  # Both terminals convert points with Xft.dpi=192, so 12pt gives the usual
  # 32 px em (3.5 mm line height on this panel).
  config.modules.apps.ghostty.fontSize = 12;
  config.modules.apps.ghostty.macKeys = true;
  config.modules.apps.kitty.fontSize = "12.0";

  config.home.file."obsidian-syncthing-ignore" = {
    force = true;
    target = "${config.programs.obsidian.vaults.main.target}/.stignore";
    text = ''
      /.obsidian
      /reMarkable/.remarkable-sync-state.json
      (?d).DS_Store
    '';
  };

  config.modules = {
    home.common.packages.enable = true;

    # secrets
    home.secrets.agenix.enable = true;

    # gui
    home.gui.xdg = {
      enable = true;
      autostart."1password" = {
        name = "1Password";
        exec = "1password --silent";
      };
      # services.picom runs the compositor as a systemd user unit; mask the
      # package's XDG autostart entry so dex cannot start a second one.
      disabledAutostartEntries = [ "picom.desktop" ];
    };
    home.gui.desktop.enable = true;
    # Blender pulls in OpenUSD/Blender C++ builds; keep the desktop role but
    # skip these large applications on this host.
    home.gui.blender.enable = false;
    home.gui.audio-transcribe-subtitles.enable = true;
    home.gui.music = {
      enable = true;
      sync.enable = true;
    };
    home.gui.browser.chrome = {
      enable = true;
      environment.LIBVA_DRIVER_NAME = "aurora";
      extraFlags = [
        "--use-gl=angle"
        "--use-angle=vulkan"
        "--render-node-override=/dev/dri/renderD128"
        "--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan,AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL,VaapiIgnoreDriverChecks"
      ];
    };
    home.gui.moonlight.enable = true;

    # apps
    apps.kitty.enable = true;
    apps.ghostty.enable = true;
    apps.obsidian.enable = true;

    # cli
    home.cli.direnv.enable = true;
    home.cli.git.enable = true;
    home.cli.hunk = {
      enable = true;
      # Trackpad scrolling through tmux feels slow at Hunk's 1-3 row auto step.
      wheelScrollLines = 6;
    };
    home.cli.tuicr.enable = true;
    home.cli.jira.enable = true;
    home.cli.jujutsu.enable = true;
    home.cli.dev.enable = true;
    home.cli.nixvim.enable = true;
    home.cli.rex.enable = true;
    home.cli.tmux.enable = true;
    home.cli.zsh.enable = true;
    home.cli.ps-kill.enable = true;
    home.cli.yazi.enable = true;
    home.cli.video-transcribe.enable = true;
    home.cli.opencode.enable = true;
    home.cli.pi-dev = {
      enable = true;
      mcp.radius.enable = true;
      providers.aiand.enable = true;
      providers.tenstorrent.enable = true;
      providers.vllm.enable = true;
    };
    home.cli.pi-roam = {
      enable = true;
      publicHosts = [ "roam.theory" ];
    };
  };

  config.home.stylix.theme = "catppuccin-mocha";
}
