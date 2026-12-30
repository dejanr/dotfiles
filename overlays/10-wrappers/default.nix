self: super:

{
  dunst = import ./dunst {
    inherit (self) colors fonts;
    inherit (super)
      stdenv
      makeWrapper
      writeTextFile
      dunst
      ;
    browser = "google-chrome-stable";
  };

  i3-config = self.callPackage ./i3-config { };

  i3blocks = self.callPackage ./i3blocks {
    i3blocks = super.i3blocks;
  };

  newsboat = import ./newsboat {
    inherit (super)
      stdenv
      makeWrapper
      writeTextFile
      newsboat
      ;
  };
}
