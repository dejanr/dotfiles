{
  description = "CTF Playwright browsers and development shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  inputs.playwright-nixpkgs.url = "github:NixOS/nixpkgs/b6018f87da91d19d0ab4cf979885689b469cdd41";

  outputs =
    { nixpkgs, playwright-nixpkgs, ... }:
    let
      forEachSystem = nixpkgs.lib.genAttrs [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
    in
    {
      devShells = forEachSystem (
        system:
        let
          pkgs = import nixpkgs { inherit system; };
          playwrightPkgs = import playwright-nixpkgs { inherit system; };
          nodejs = pkgs.nodejs_24;
          driver = playwrightPkgs.playwright-driver;
          rushTools =
            map
              (
                name:
                pkgs.writeShellApplication {
                  inherit name;
                  runtimeInputs = [
                    nodejs
                    pkgs.git
                  ];
                  text = ''
                    root="$(git rev-parse --show-toplevel)"
                    exec node "$root/common/scripts/install-run-${name}.js" "$@"
                  '';
                }
              )
              [
                "rush"
                "rushx"
                "rush-pnpm"
              ];
        in
        {
          default = pkgs.mkShell (
            {
              packages = rushTools ++ [
                nodejs
                pkgs.git
              ];
              PLAYWRIGHT_BROWSERS_PATH = "${driver.browsers}";
              PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
              # PM2 names every app after $name, which mkShell exports as "nix-shell-env".
              shellHook = ''
                unset name
              '';
            }
            // pkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
              PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "1";
              PLAYWRIGHT_HOST_PLATFORM_OVERRIDE =
                if system == "x86_64-linux" then "ubuntu24.04-x64" else "ubuntu24.04-arm64";
              # WebKit bundles libgbm from this pin and aborts with the host's newer Mesa EGL driver.
              __EGL_VENDOR_LIBRARY_FILENAMES = "${playwrightPkgs.mesa}/share/glvnd/egl_vendor.d/50_mesa.json";
            }
          );
        }
      );
      formatter = forEachSystem (system: nixpkgs.legacyPackages.${system}.nixfmt);
    };
}
