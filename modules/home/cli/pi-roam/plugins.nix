# The Pi Roam plugins kept in this repository, packaged for the Pi's own plugin folder
# (`~/.config/pi/server/<name>/plugins/`): each one the plugin as Pi Roam loads it — the manifest, the TypeScript
# facets and the docs — without its development files (`package.json`, lockfile, tsconfig, biome, tests, node_modules),
# so the running Pi needs no install: home-manager puts the built plugin in its plugin folder on every machine.
{ lib, pkgs }:

let
  # One plugin folder from `plugins/<name>`: what Pi Roam loads, without the development files.
  plugin =
    name:
    let
      manifest = builtins.fromJSON (builtins.readFile (./plugins + "/${name}/plugin.json"));
      source = lib.cleanSourceWith {
        src = ./plugins + "/${name}";
        filter =
          path: _type:
          !builtins.elem (baseNameOf path) [
            "node_modules"
            "test"
            ".gitignore"
            "biome.json"
            "tsconfig.json"
            "package.json"
            "package-lock.json"
          ];
      };
    in
    pkgs.stdenvNoCC.mkDerivation {
      pname = "pi-roam-plugin-${name}";
      inherit (manifest) version;
      src = source;
      dontBuild = true;
      installPhase = ''
        runHook preInstall
        mkdir -p "$out"
        cp -a . "$out/"
        runHook postInstall
      '';
      meta = {
        inherit (manifest) description;
      };
    };
in
{
  review = plugin "review";
  todos = plugin "todos";
}
