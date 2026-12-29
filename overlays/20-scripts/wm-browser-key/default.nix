{ pkgs }:

pkgs.stdenv.mkDerivation {
  pname = "wm-browser-key";
  version = "0.1.0";
  src = ./wm-browser-key.c;
  dontUnpack = true;
  nativeBuildInputs = [ pkgs.pkg-config ];
  buildInputs = [
    pkgs.libx11
    pkgs.libxtst
    pkgs.libxi
  ];
  buildPhase = ''
    runHook preBuild
    $CC $CFLAGS "$src" -o wm-browser-key $(pkg-config --cflags --libs x11 xtst xi)
    runHook postBuild
  '';
  installPhase = ''
    runHook preInstall
    install -Dm755 wm-browser-key $out/bin/wm-browser-key
    runHook postInstall
  '';
}
