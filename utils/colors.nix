{ lib }:

{
  tint =
    background: percent: foreground:
    "#"
    +
      lib.concatMapStrings
        (
          offset:
          let
            bg = lib.fromHexString (builtins.substring offset 2 background);
            fg = lib.fromHexString (builtins.substring offset 2 foreground);
            channel = builtins.div (bg * (100 - percent) + fg * percent + 50) 100;
          in
          lib.toLower (lib.fixedWidthString 2 "0" (lib.toHexString channel))
        )
        [
          0
          2
          4
        ];
}
