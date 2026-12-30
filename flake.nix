{
  description = "NixOS configuration";

  inputs = {
    ssh-keys = {
      url = "https://github.com/dejanr.keys";
      flake = false;
    };

    disko.url = "github:nix-community/disko/latest";
    disko.inputs.nixpkgs.follows = "nixpkgs";

    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    nixpkgs-mesa.url = "github:nixos/nixpkgs/c5ae371f1a6a7fd27823";

    nix.url = "github:nixos/nix/2.32.0";

    agenix.url = "github:ryantm/agenix";
    agenix.inputs.nixpkgs.follows = "nixpkgs";

    nix-darwin.url = "github:LnL7/nix-darwin";
    nix-darwin.inputs.nixpkgs.follows = "nixpkgs";

    home-manager = {
      url = "github:nix-community/home-manager";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    comfyui-nix = {
      url = "github:utensils/comfyui-nix";
    };

    nur = {
      url = "github:nix-community/NUR";
    };

    nix-gaming.url = "github:fufexan/nix-gaming";

    nix-cachyos-kernel.url = "github:xddxdd/nix-cachyos-kernel/release";

    rust-overlay = {
      url = "github:oxalica/rust-overlay";
      flake = false;
    };

    nixos-apple-silicon.url = "github:tpwrules/nixos-apple-silicon";
    nixos-apple-silicon.inputs.nixpkgs.follows = "nixpkgs";

    # Apple Silicon (Asahi) hardware support for Macs on NixOS.
    aurora.url = "github:aurora-silicon/nixos-aurora";

    stylix = {
      url = "github:nix-community/stylix";
      inputs = {
        nixpkgs.follows = "nixpkgs";
        nur.follows = "nur";
        tinted-schemes.follows = "tinted-schemes";
      };
    };

    systems.url = "github:nix-systems/default";

    tinted-schemes = {
      flake = false;
      url = "github:tinted-theming/schemes";
    };

    nightfox = {
      url = "github:EdenEast/nightfox.nvim";
      flake = false;
    };

    devenv.url = "github:cachix/devenv";
    devenv.inputs.nixpkgs.follows = "nixpkgs";

    nixvim = {
      url = "github:nix-community/nixvim";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    pi-dev = {
      url = "github:earendil-works/pi";
      flake = false;
    };

    dejli-browser = {
      url = "git+ssh://git@github.com/dejli/browser?ref=main";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    draw.url = "git+ssh://git@github.com/dejli/draw?ref=main";

    demo-it = {
      url = "github:dejanr/demo-it";
    };

    video-transcribe = {
      url = "github:dejanr/video-transcribe";
    };

    monstar = {
      url = "github:rockorager/monstar";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    hunk = {
      url = "github:modem-dev/hunk";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    rex = {
      url = "tarball+https://pkgs.superlogical.com/rex/nix/stable.tar.gz";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    dms = {
      url = "github:AvengeMedia/DankMaterialShell/stable";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    dank-greeter = {
      url = "github:duxlabs-dev/dux-greeter";
      inputs.nixpkgs.follows = "nixpkgs";
    };

  };

  outputs =
    {
      self,
      home-manager,
      nix-darwin,
      nixos-apple-silicon,
      nixpkgs,
      nur,
      nix-gaming,
      rust-overlay,
      stylix,
      agenix,
      disko,
      devenv,
      nixvim,
      ...
    }@inputs:

    let
      forEachSystem = nixpkgs.lib.genAttrs [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      forEachPkgs = f: forEachSystem (system: f nixpkgs.legacyPackages.${system});

      utils = import ./utils/imports.nix { lib = nixpkgs.lib; };
      importsFrom = utils.importsFrom;
      overlays =
        let
          paths = [ ./overlays ];
        in
        [ inputs.dejli-browser.overlays.default ]
        ++ builtins.concatMap (
          path:
          (map (n: import (path + ("/" + n))) (
            builtins.filter (
              n: builtins.match ".*\\.nix" n != null || builtins.pathExists (path + ("/" + n + "/default.nix"))
            ) (builtins.attrNames (builtins.readDir path))
          ))
        ) paths;
      mkHostSystem =
        {
          nixosLib,
          system,
          hostConfig,
          hostName,
          modules ? [ ],
          extraConfig ? { },
          overlays,
        }:
        nixosLib.nixosSystem {
          modules = modules ++ [
            {
              nixpkgs.hostPlatform = system;
              networking.hostName = hostName;
              networking.timeServers = [
                "1.amazon.pool.ntp.org"
                "2.amazon.pool.ntp.org"
                "3.amazon.pool.ntp.org"
              ];
              nixpkgs.overlays = overlays;
            }
            extraConfig
            stylix.nixosModules.stylix
            nur.modules.nixos.default
            nix-gaming.nixosModules.pipewireLowLatency
            agenix.nixosModules.default
            disko.nixosModules.disko
            inputs.dms.nixosModules.dank-material-shell
            inputs.dank-greeter.nixosModules.default
            ./modules/nixos/default.nix
            (./. + "/hosts/${hostConfig}/configuration.nix")
            home-manager.nixosModules.home-manager
            {
              home-manager = {
                useUserPackages = true;
                useGlobalPkgs = true;
                extraSpecialArgs = {
                  inherit inputs system importsFrom;
                };
                users.dejanr.imports = [
                  (./. + "/hosts/${hostConfig}/home.nix")
                ];
                sharedModules = [
                  agenix.homeManagerModules.default
                  stylix.homeModules.stylix
                  nixvim.homeModules.nixvim
                  inputs.demo-it.homeManagerModules.default
                ];
              };
            }
          ];
          specialArgs = {
            inherit inputs importsFrom;
          };
        };

      mkSystem =
        pkgs: system: hostConfig: hostName:
        mkHostSystem {
          nixosLib = pkgs.lib;
          inherit system hostConfig hostName;
          overlays = [
            nix-gaming.overlays.default
            (import rust-overlay)
            nixos-apple-silicon.overlays.apple-silicon-overlay
            nixos-apple-silicon.overlays.default
            nur.overlays.default
            devenv.overlays.default
          ]
          ++ overlays;
        };

      mkAuroraSystem =
        hostConfig: hostName:
        mkHostSystem {
          nixosLib = inputs.aurora.inputs.nixpkgs.lib;
          system = "aarch64-linux";
          inherit hostConfig hostName;
          modules = [
            inputs.aurora.inputs.apple-silicon.nixosModules.default
            inputs.aurora.nixosModules.default
            inputs.aurora.nixosModules.image
            inputs.aurora.nixosModules.installed
          ];
          extraConfig = {
            nix.registry.nixpkgs.flake = nixpkgs.lib.mkDefault inputs.aurora.inputs.nixpkgs;
          };
          overlays = [
            inputs.aurora.inputs.apple-silicon.overlays.default
            inputs.aurora.overlays.default
            nix-gaming.overlays.default
            (import rust-overlay)
            nur.overlays.default
            devenv.overlays.default
          ]
          ++ overlays;
        };

      mkCiGuest =
        hostName:
        nixpkgs.lib.nixosSystem {
          modules = [
            ./modules/ci/runner-guest.nix
            { networking.hostName = hostName; }
          ];
        };

      nixvimConfig =
        system:
        let
          nixvim' = nixvim.legacyPackages.${system};
          nixvimModule = {
            pkgs = nixpkgs.legacyPackages.${system};
            module = import ./modules/home/cli/nixvim;
            extraSpecialArgs = { inherit inputs; };
          };
        in
        nixvim'.makeNixvimWithModule nixvimModule;

    in
    {
      formatter = forEachPkgs (pkgs: pkgs.nixfmt-tree);
      devShells = forEachPkgs (pkgs: import ./shell.nix { inherit pkgs agenix; });
      packages = forEachSystem (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          nvim = nixvimConfig system;
          default = nixvimConfig system;
          pi-dev-coding-agent = import ./modules/home/cli/pi-dev/nix/package.nix {
            inherit pkgs;
            pi-dev-src = inputs.pi-dev;
          };
          blender-mcp = import ./modules/home/cli/pi-dev/nix/blender-mcp.nix {
            inherit pkgs;
          };
          cccc = import ./modules/home/cli/pi-dev/nix/cccc.nix {
            inherit pkgs;
          };
          pi-dev-ds4 = import ./modules/home/cli/pi-dev/nix/ds4.nix {
            inherit pkgs;
          };
          pi-usage-bars = import ./modules/home/cli/pi-dev/nix/extensions/usage-bars.nix {
            inherit pkgs;
          };
          pi-dev-extensions = import ./modules/home/cli/pi-dev/nix/extensions.nix {
            inherit pkgs;
            extensions-src = self + "/modules/home/cli/pi-dev";
            pi-dev-src = inputs.pi-dev;
            pi-dev = self.packages.${system}.pi-dev-coding-agent;
          };
        }
        // nixpkgs.lib.optionalAttrs (system == "x86_64-linux") {
          dejli-browser = inputs.dejli-browser.packages.${system}.dejli-browser;
        }
      );
      checks.x86_64-linux.nix-ci =
        assert import ./scripts/check-nix-ci.nix self;
        nixpkgs.legacyPackages.x86_64-linux.runCommand "nix-ci-check" { } "touch $out";

      checks.x86_64-linux.chrome-profiles =
        let
          pkgs = self.nixosConfigurations.omega.pkgs;
          inherit (pkgs) lib;
          browser = pkgs.writeShellScriptBin "google-chrome-stable" ''
            printf '%s\0' "$@"
          '';
          home =
            (inputs.home-manager.lib.homeManagerConfiguration {
              inherit pkgs;
              modules = [
                ./modules/home/gui/browser/chrome.nix
                {
                  home.username = "test";
                  home.homeDirectory = "/home/test";
                  home.stateVersion = "23.11";
                  modules.home.gui.browser.chrome = {
                    enable = true;
                    package = browser;
                  };
                }
              ];
            }).config;
          personal = home.home.sessionVariables.BROWSER;
          work = lib.getExe (
            lib.findFirst (
              package: package.name == "chrome-work"
            ) (throw "Missing Work launcher") home.home.packages
          );
        in
        assert
          home.xdg.mimeApps.defaultApplications."x-scheme-handler/https" == [
            "chrome-personal.desktop"
          ];
        assert home.xdg.desktopEntries.chrome-personal.exec == "${personal} %U";
        assert home.xdg.desktopEntries.chrome-work.exec == "${work} %U";
        pkgs.runCommand "chrome-profiles-check" { nativeBuildInputs = [ pkgs.python3 ]; } ''
          python3 - <<'PY'
          import os
          import subprocess
          from pathlib import Path

          root = Path(os.environ["TMPDIR"])
          for data_home in (None, "", str(root / "data with spaces")):
              env = dict(os.environ, HOME=str(root / "home with spaces"))
              env.pop("XDG_DATA_HOME", None)
              if data_home is not None:
                  env["XDG_DATA_HOME"] = data_home
              base = data_home or str(Path(env["HOME"]) / ".local/share")
              for profile, launcher in (("Personal", "${personal}"), ("Work", "${work}")):
                  for extra in ([], ["--new-window"], ["https://example.com/?a=1&b=two words", "file:///tmp/it's%20here.html"]):
                      output = subprocess.check_output([launcher, *extra], env=env)
                      actual = [arg.decode() for arg in output.split(b"\0")[:-1]]
                      assert actual == [
                          f"--user-data-dir={base}/chrome-profiles/{profile}",
                          f"--class=chrome-{profile.lower()}",
                          "--no-first-run",
                          "--no-default-browser-check",
                          *extra,
                      ], actual
          PY
          touch "$out"
        '';

      checks.x86_64-linux.framework-desktop =
        let
          framework = self.nixosConfigurations.framework;
          pkgs = framework.pkgs;
          inherit (pkgs) lib;
          cfg = framework.config;
          home = cfg.home-manager.users.dejanr;
          desktopConfig = home.modules.home.gui.dms.package;
          niriConfig = builtins.dirOf home.xdg.configFile."niri/config.kdl".source;
        in
        assert lib.hasSuffix "/dms/managed/settings.json" home.xdg.configFile."dms/settings.json".target;
        assert lib.hasSuffix "/dms/managed/plugin_settings.json"
          home.xdg.configFile."dms/plugin_settings.json".target;
        assert !home.programs.dank-material-shell.systemd.enable;
        assert home.modules.home.gui.niri.package.outPath == cfg.programs.niri.package.outPath;
        assert lib.all (name: !lib.hasPrefix "niri/dms/" name) (builtins.attrNames home.xdg.configFile);
        assert !cfg.systemd.user.services.niri.restartIfChanged;
        assert cfg.systemd.user.services.dms.environment.DMS_DISABLE_MATUGEN == "1";
        assert !home.modules.home.gui.browser.dejli-browser.enable;
        assert home.modules.home.gui.browser.chrome.enable;
        assert lib.hasSuffix "/bin/chrome-personal" home.home.sessionVariables.BROWSER;
        assert home.modules.apps.ghostty.enable;
        assert !home.modules.apps.monstar.enable;
        assert
          home.xdg.mimeApps.defaultApplications."x-scheme-handler/https" == [
            "chrome-personal.desktop"
          ];
        pkgs.runCommand "framework-desktop-check" { nativeBuildInputs = [ pkgs.python3 ]; } ''
          export HOME="$TMPDIR/home"
          export XDG_CONFIG_HOME="$HOME/.config"
          export XDG_STATE_HOME="$HOME/.local/state"
          mkdir -p "$XDG_CONFIG_HOME/niri"
          cp -R --no-preserve=mode ${niriConfig}/. "$XDG_CONFIG_HOME/niri/"
          ${lib.getExe desktopConfig} prepare
          ${lib.getExe desktopConfig} check
          grep -F 'spawn-sh "ghostty +new-window || ghostty"' "$XDG_CONFIG_HOME/niri/managed/binds.kdl"
          grep -F 'spawn "chrome-personal" "--new-window"' "$XDG_CONFIG_HOME/niri/managed/binds.kdl"
          grep -F 'spawn "chrome-work" "--new-window"' "$XDG_CONFIG_HOME/niri/managed/binds.kdl"
          ${lib.getExe cfg.programs.niri.package} validate --config "$XDG_CONFIG_HOME/niri/config.kdl"
          python3 - <<'PY'
          import json
          import os
          from pathlib import Path

          settings = Path(os.environ["XDG_CONFIG_HOME"]) / "dms/settings.json"
          preferences = json.loads(settings.read_text())
          preferences["clockFormat"] = "12h"
          settings.write_text(json.dumps(preferences))
          session = Path(os.environ["XDG_STATE_HOME"]) / "dms/session.json"
          state = json.loads(session.read_text())
          state["launcherQueryHistory"] = ["preserve history"]
          session.write_text(json.dumps(state))
          PY
          if ${lib.getExe desktopConfig} check; then
            echo "Expected temporary preferences to differ from the profile" >&2
            exit 1
          fi
          ${lib.getExe desktopConfig} prepare
          ${lib.getExe desktopConfig} check
          python3 - <<'PY'
          import json
          import os
          from pathlib import Path

          session = Path(os.environ["XDG_STATE_HOME"]) / "dms/session.json"
          assert json.loads(session.read_text())["launcherQueryHistory"] == ["preserve history"]
          PY
          touch "$out"
        '';

      nixosConfigurations = {
        alpha = mkSystem inputs.nixpkgs "x86_64-linux" "alpha" "alpha";
        atlas = mkSystem inputs.nixpkgs "x86_64-linux" "atlas" "atlas";
        framework = mkSystem inputs.nixpkgs "x86_64-linux" "framework" "framework";
        omega = mkSystem inputs.nixpkgs "x86_64-linux" "omega" "omega";
        omega-ci = mkCiGuest "omega-ci";
        framework-ci = mkCiGuest "framework-ci";
        dejli = mkSystem inputs.nixpkgs "aarch64-linux" "dejli" "dejli";
        m910q1 = mkSystem inputs.nixpkgs "x86_64-linux" "m910q" "m910q1";
        m910q2 = mkSystem inputs.nixpkgs "x86_64-linux" "m910q" "m910q2";
        m910q3 = mkSystem inputs.nixpkgs "x86_64-linux" "m910q" "m910q3";
        m910q4 = mkSystem inputs.nixpkgs "x86_64-linux" "m910q" "m910q4";
        vm = mkSystem inputs.nixpkgs "x86_64-linux" "vm" "vm";
        zima = mkSystem inputs.nixpkgs "x86_64-linux" "zima" "zima";
        ultra = mkSystem inputs.nixpkgs "aarch64-linux" "ultra" "ultra";
        theory = mkAuroraSystem "theory" "theory";
      };
      darwinConfigurations =
        let
          username = "d509506";
          system = "aarch64-darwin";
        in
        {
          mbp-work-ci = nix-darwin.lib.darwinSystem {
            specialArgs = { inherit inputs; };
            modules = [ ./hosts/mbp-work-ci/configuration.nix ];
          };
          "M-G1997RD02K" = nix-darwin.lib.darwinSystem {
            inherit system;
            specialArgs = {
              inherit inputs system importsFrom;
            };
            modules = [
              ./modules/darwin/default.nix
              ./hosts/mbp-work/configuration.nix
              home-manager.darwinModules.home-manager
              {
                users.users.${username}.home = "/Users/${username}";
                home-manager = {
                  useUserPackages = true;
                  useGlobalPkgs = true;
                  extraSpecialArgs = {
                    inherit inputs system importsFrom;
                  };
                  users.${username}.imports = [ (./. + "/hosts/mbp-work/home.nix") ];
                  sharedModules = [
                    agenix.homeManagerModules.default
                    stylix.homeModules.stylix
                    nixvim.homeModules.nixvim
                    inputs.demo-it.homeManagerModules.default
                  ];
                };
                nixpkgs.overlays = [ nur.overlays.default ] ++ overlays;
              }
            ];
          };
        };
    };
}
