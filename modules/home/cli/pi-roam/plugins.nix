# The Pi Roam plugins kept in this repository — one plugin repository: `todos`, `worker`, `review` — packaged for the
# Pi's own plugin folder (`~/.config/pi/server/<name>/plugins/dejan`): the manifests, the TypeScript facets, the docs
# and the repository's `package.json` (its `chord.plugins` names the three), without the development files (tests,
# tsconfig, biome, lockfile, node_modules). Home-manager links the built repository into the Pi's plugin folder, so the
# running Pi loads the plugins by Apply with no install per machine.
{ lib, pkgs }:

pkgs.stdenvNoCC.mkDerivation {
  pname = "dejan-pi-roam-plugins";
  version = "0.1.0";

  src = lib.cleanSourceWith {
    src = ./plugins;
    filter =
      path: _type:
      !builtins.elem (baseNameOf path) [
        "node_modules"
        "test"
        ".gitignore"
        "biome.json"
        "tsconfig.json"
        "package-lock.json"
      ];
  };

  nativeBuildInputs = [ pkgs.jq ];
  dontBuild = true;

  installPhase = ''
    runHook preInstall
    mkdir -p "$out"
    cp -a . "$out/"
    # The runtime manifest: the repository's chord section only (no dev dependencies to install).
    jq '{name, version, type, chord, exports}' package.json > "$out/package.json"
    runHook postInstall
  '';

  meta = {
    description = "Dejan's Pi Roam plugins: todos, worker, review";
  };
}
