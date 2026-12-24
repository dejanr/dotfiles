{ pkgs, ... }:

let
  runtimePath = pkgs.lib.makeBinPath (
    with pkgs;
    [
      coreutils
      gawk
      gnugrep
      gnused
      i3
      jq
      libxcvt
      procps
      umu-launcher
      util-linux
      xorg.xrandr
    ]
  );

  utility = pkgs.writeShellScriptBin "sunshine-display" ''
    export CVT="${pkgs.libxcvt}/bin/cvt"
    export PATH="${runtimePath}:$PATH"
    ${builtins.readFile ./sunshine-display.sh}
  '';
in
pkgs.runCommand "sunshine-display" { } ''
  mkdir -p $out/bin $out/share/sunshine-display
  ln -s ${utility}/bin/sunshine-display $out/bin/sunshine-display
  install -Dm644 ${./launch-wowf.bat} $out/share/sunshine-display/launch-wowf.bat
''
