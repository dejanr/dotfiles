{
  writeScript,
  colors,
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
  bluetooth-headset = writeScript "bluetooth-headset" (import ./scripts/bluetooth-headset.nix { });
  language = writeScript "audio" (import ./scripts/language.nix { });
  dejli-script = writeScript "audio" (import ./scripts/dejli-script.nix { });
  app-audio = writeScript "app-audio" (import ./scripts/app-audio.nix { inherit pulseaudio; });
  exit-node = writeScript "exit-node" (import ./scripts/exit-node.nix { });
  joycon-gamepad = writeScript "joycon-gamepad" (
    import ./scripts/joycon-gamepad.nix {
      inherit colors libnotify systemd;
    }
  );
  battery = writeScript "battery" (import ./scripts/battery.nix { inherit colors; });
  batteryBlock = ''
    [battery]
    interval=30
    command=${battery}

    [seperator]

  '';
  joyconBlock = ''
    [seperator]

    [joycon-gamepad]
    command=${joycon-gamepad}
    interval=5
    label= 

  '';
in
''
  full_text=|
  align=center
  separator=false
  separator_block_width=5

''
+ prependConfig
+ "\n"
+ ''
  [seperator]

  [exit-node]
  interval=5
  command=${exit-node} "Belgrade" "󰖂 home"

  [seperator]

  [dejli-screenshot]
  interval=5
  command=${dejli-script} "dejli-screenshot" "/tmp/dejli-screenshot.pid" " screenshot"

  [seperator]

  [dejli-audio]
  interval=5
  command=${dejli-script} "dejli-audio" "/tmp/dejli-audio.pid" " audio"

  [seperator]

  [dejli-gif]
  interval=5
  command=${dejli-script} "dejli-gif" "/tmp/dejli-gif.pid" "◯ gif"

  # [seperator]
  #
  # [bluetooth-headset]
  # interval=5
  # command=${bluetooth-headset} "14:3F:A6:A3:47:F3"
  # label=
  # color=${colors.foreground}

  ${if enableJoyconGamepad then joyconBlock else ""}
  [seperator]

  [language]
  command=${language}
  interval=1
  label= 
  color=${colors.foreground}

  [seperator]

  ${if enableBattery then batteryBlock else ""}
  [date]
  command=echo " `date +'%A ◦ %d %B ◦ %Y'`"
  interval=1
  label= 
  color=${colors.foreground}

  [seperator]

  [time]
  command=echo " `date +'%H:%M'`"
  interval=1
  label= 
  color=${colors.foreground}

  [seperator]
''
+ extraConfig
