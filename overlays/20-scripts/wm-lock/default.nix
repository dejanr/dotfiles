{ pkgs }:

with pkgs;
let
  name = "wm-lock";
  source = import ./script.nix {
    inherit (pkgs) i3lock-color procps xset;
  };
in
stdenv.mkDerivation {
  name = name;
  script = writeScript name source;
  phases = [ "installPhase" ];
  propagatedBuildInputs = [ pkgs.i3lock-color ];
  installPhase = ''
    mkdir -p $out/bin
    echo "$script" > $out/bin/$name
    chmod +x $out/bin/$name
  '';
}
