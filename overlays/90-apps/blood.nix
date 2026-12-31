{
  lib,
  stdenv,
  fetchurl,
  makeWrapper,
  autoPatchelfHook,
  clang,
}:

let
  version = "0.0.28";
  sources = {
    x86_64-linux = {
      platform = "linux-x86_64";
      hash = "sha256-ZyL0jsBAcBdZXAU5aCB3EyOFYHcQ8WV+N2aISmSDNls=";
    };
    aarch64-linux = {
      platform = "linux-arm64";
      hash = "sha256-ZXYQ82osCwQUimUfLxMI9Y7zBOEfKZGkt+CtIgfbG84=";
    };
    aarch64-darwin = {
      platform = "macos-arm64";
      hash = "sha256-ZwN/SxPW6OrP2fMg2sKgL59v45MmO+0G0CuigdstnuE=";
    };
  };
  source = sources.${stdenv.hostPlatform.system};
in
stdenv.mkDerivation {
  pname = "blood";
  inherit version;

  src = fetchurl {
    url = "https://github.com/anomalyco/blood/releases/download/v${version}/blood-${version}-${source.platform}.tar.gz";
    inherit (source) hash;
  };

  sourceRoot = ".";

  dontBuild = true;

  nativeBuildInputs = [ makeWrapper ] ++ lib.optionals stdenv.hostPlatform.isLinux [ autoPatchelfHook ];

  buildInputs = lib.optionals stdenv.hostPlatform.isLinux [ stdenv.cc.cc.lib ];

  installPhase = ''
    runHook preInstall

    install -Dm755 blood "$out/bin/blood"
    install -Dm755 blood-dev "$out/bin/blood-dev"
    mkdir -p "$out/share/blood"
    cp -r share/. "$out/share/blood/"
    cp -r std-store "$out/share/blood/std-store"
    install -Dm644 LICENSE "$out/share/licenses/blood/LICENSE"

    runHook postInstall
  '';

  postFixup = ''
    for bin in blood blood-dev; do
      wrapProgram "$out/bin/$bin" \
        --set-default BLOOD_STD_STORE "$out/share/blood/std-store" \
        ${lib.optionalString stdenv.hostPlatform.isLinux ''
          --prefix PATH : ${lib.makeBinPath [ clang ]}
        ''}
    done
  '';

  meta = {
    description = "A stupidly fast language for building anything";
    homepage = "https://github.com/anomalyco/blood";
    license = lib.licenses.mit;
    mainProgram = "blood";
    platforms = lib.attrNames sources;
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
  };
}
