{
  lib,
  stdenvNoCC,
  fetchurl,
  versionCheckHook,
}:
let
  version = "2.0.15";
  sources = {
    x86_64-linux = {
      platform = "linux-x86_64";
      hash = "sha256-IP/gzmdkLY4kCS7A5j164MMQjIqvgE+SkGamP1g8988=";
    };
    aarch64-linux = {
      platform = "linux-aarch64";
      hash = "sha256-l6si1ET/OjDsesVN1RtS62r4vIZnkSLE1nC+SY79jrc=";
    };
    x86_64-darwin = {
      platform = "macos-x86_64";
      hash = "sha256-xeNXG1mKpdTEK5e+sVhHH5iITC6zYdx6/IMcwpIeFeo=";
    };
    aarch64-darwin = {
      platform = "macos-aarch64";
      hash = "sha256-B/mqC0BIwoh4iPVBm4CL18yBu2cjdyDzIIDKbtVu9BA=";
    };
  };
  source = sources.${stdenvNoCC.hostPlatform.system};
in
stdenvNoCC.mkDerivation {
  pname = "grok-build";
  inherit version;

  src = fetchurl {
    url = "https://x.ai/cli/unified/agent-host-${version}-${source.platform}";
    inherit (source) hash;
  };

  dontUnpack = true;
  dontBuild = true;
  dontFixup = true;

  installPhase = ''
    runHook preInstall
    install -Dm755 "$src" "$out/bin/agent-host"
    ln -s agent-host "$out/bin/grok"
    ln -s agent-host "$out/bin/g"
    runHook postInstall
  '';

  doInstallCheck = true;
  nativeInstallCheckInputs = [ versionCheckHook ];
  versionCheckProgramArg = "--version";

  meta = {
    description = "Command-line coding agent by xAI";
    homepage = "https://docs.x.ai/build/overview";
    license = lib.licenses.unfreeRedistributable;
    platforms = lib.attrNames sources;
    mainProgram = "grok";
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
  };
}
