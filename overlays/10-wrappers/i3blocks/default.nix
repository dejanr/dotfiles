{
  stdenv,
  makeWrapper,
  writeTextFile,
  writeScript,
  colors,
  i3blocks,
  xorg,
  libnotify,
  maim,
  xclip,
  pulseaudio,
  systemd,
  enableJoyconGamepad ? true,
  enableBattery ? false,
  prependConfig ? "",
  extraConfig ? "",
}:
let
  config = import ./config.nix {
    inherit
      writeScript
      colors
      xorg
      libnotify
      maim
      xclip
      pulseaudio
      systemd
      ;
    inherit enableJoyconGamepad enableBattery prependConfig extraConfig;
  };
  execPath = "bin";
  configFile = writeTextFile {
    name = "config";
    text = config;
  };
in
stdenv.mkDerivation {
  name = "i3blocks-wrapper";
  buildInputs = [ makeWrapper ];
  propagatedBuildInputs = [
    i3blocks
    libnotify
  ];
  phases = [ "buildPhase" ];
  buildCommand = ''
    mkdir -p $out/bin
    makeWrapper ${i3blocks}/${execPath}/i3blocks $out/bin/i3blocks --add-flags "-c ${configFile}"
  '';
}
