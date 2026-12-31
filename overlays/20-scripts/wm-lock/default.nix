{ pkgs }:

let
  wallpaper = import ../wallpaper.nix { inherit pkgs; };
  lockWallpaper = pkgs.runCommand "wm-lock-wallpaper.png" { nativeBuildInputs = [ pkgs.imagemagick ]; } ''
    magick "${wallpaper}" -resize 3456x2160^ -gravity center -extent 3456x2160 $out
  '';
  source = import ./script.nix {
    inherit (pkgs) i3lock-color procps xset;
    inherit lockWallpaper;
  };
in
pkgs.writeShellScriptBin "wm-lock" source
