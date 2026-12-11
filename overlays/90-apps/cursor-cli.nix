{
  cursor-cli,
  fetchurl,
  lib,
  stdenv,
}:

let
  version = "2026.12.10-bbb5732";
  releases = {
    x86_64-linux = {
      platform = "linux/x64";
      hash = "sha256-BcxGCdQVuJ0u8IdznZjAjBzvjgH5b/r46tdmurd5TfU=";
    };
    aarch64-linux = {
      platform = "linux/arm64";
      hash = "sha256-hnECqMBj8d/5MzxEPrfwSkw6RGuumk8DIn1jr6cDlcw=";
    };
    x86_64-darwin = {
      platform = "darwin/x64";
      hash = "sha256-OoctYbrCadrDjGjDerc10qSWzs7XNCO2QH9pCzpq+V0=";
    };
    aarch64-darwin = {
      platform = "darwin/arm64";
      hash = "sha256-z1D/113RRoK+l8ywPHSCxoOv6rArSC+5zucM+1YCY38=";
    };
  };
  sources = lib.mapAttrs (
    _: release:
    fetchurl {
      url = "https://downloads.cursor.com/lab/${version}/${release.platform}/agent-cli-package.tar.gz";
      inherit (release) hash;
    }
  ) releases;
in
cursor-cli.overrideAttrs (old: {
  inherit version;
  src = sources.${stdenv.hostPlatform.system};
  postInstall =
    (old.postInstall or "")
    + ''
      substituteInPlace "$out/share/cursor-agent/cursor-agent" \
        --replace-fail '"$SCRIPT_DIR/index.js" "$@"' '"$SCRIPT_DIR/index.js" --disable-auto-update "$@"'
      ln -s cursor-agent "$out/bin/agent"
    ''
    + lib.optionalString stdenv.hostPlatform.isDarwin ''
      substituteInPlace "$out/share/cursor-agent/cursor-agent" \
        --replace-fail 'set -euo pipefail' 'set -euo pipefail
      if [ "''${NODE_OPTIONS:-}" = "--use-openssl-ca" ]; then
        unset NODE_OPTIONS
      fi'
    '';
  passthru = builtins.removeAttrs (old.passthru or { }) [ "updateScript" ] // {
    inherit sources;
  };
  meta = old.meta // {
    platforms = lib.attrNames sources;
  };
})
