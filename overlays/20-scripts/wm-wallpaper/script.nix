{ pkgs }:

let
  wallpaper = import ../wallpaper.nix { inherit pkgs; };
in
''
  ${pkgs.feh}/bin/feh --bg-fill ${wallpaper} &
''
