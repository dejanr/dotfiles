{ pkgs, lib }:

let
  nodeVersion = "26.15.1";
  nodePlatforms = {
    x86_64-linux = {
      platform = "linux-x64";
      hash = "sha256-OC5/iklsJC/PogY9I9eQTLWwYppssFniZUjwR1EeQa4=";
    };
    aarch64-linux = {
      platform = "linux-arm64";
      hash = "sha256-R3QMR5yDnewXS//8zaggdUAhHE0zAxdZ+haEcvL6ZCA=";
    };
    aarch64-darwin = {
      platform = "darwin-arm64";
      hash = "sha256-bAuxXe/i9c6EBFbB+7R6nlOleDrmptoAFLc7uB8NLSA=";
    };
  };
  nodePlatform =
    nodePlatforms.${pkgs.stdenv.hostPlatform.system}
      or (throw "pi-roam: unsupported Node platform ${pkgs.stdenv.hostPlatform.system}");

  nodejs = pkgs.stdenv.mkDerivation {
    pname = "nodejs";
    version = nodeVersion;

    src = pkgs.fetchurl {
      url = "https://nodejs.org/dist/v${nodeVersion}/node-v${nodeVersion}-${nodePlatform.platform}.tar.xz";
      hash = nodePlatform.hash;
    };

    dontConfigure = true;
    dontBuild = true;

    nativeBuildInputs = lib.optionals pkgs.stdenv.hostPlatform.isLinux [ pkgs.autoPatchelfHook ];
    buildInputs = lib.optionals pkgs.stdenv.hostPlatform.isLinux [
      pkgs.stdenv.cc.cc.lib
      pkgs.zlib
    ];

    installPhase = ''
      runHook preInstall
      mkdir -p "$out"
      cp -a . "$out/"
      find "$out" -type f -exec sed -i -e "1s|^#!/usr/bin/env node\$|#!$out/bin/node|" {} +
      runHook postInstall
    '';

    passthru = {
      python = pkgs.python3;
    };

    meta = {
      description = "Event-driven I/O framework for the V8 JavaScript engine";
      homepage = "https://nodejs.org";
      license = lib.licenses.mit;
      platforms = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      mainProgram = "node";
    };
  };
in
pkgs.buildNpmPackage (finalAttrs: {
  pname = "pi-roam";
  version = "1.11.0";

  src = pkgs.fetchurl {
    url = "https://registry.npmjs.org/@earendil-works/pi-roam/-/pi-roam-1.11.0.tgz";
    hash = "sha256-MPdG4nAMxUT6Za9KWVV7WfpUVIbPBEGnvkcFQ4Kue0o=";
  };

  inherit nodejs;
  npmDepsHash = "sha256-SNsckC5RkbgDl3BVOKXXS/Oeybu7Qq7TpXOXi/xFZgQ=";
  npmFlags = [ "--ignore-scripts" ];
  dontNpmBuild = true;

  postPatch = ''
    cp ${./package-lock.json} package-lock.json
    # Pi Roam rejects reverse-proxy Host headers until they are added in Settings; seed the store from the host profile.
    substituteInPlace plugins/public-address/store.ts \
      --replace-fail 'initial: () => ({ hosts: [] }),' 'initial: () => ({ hosts: (process.env.PI_ROAM_PUBLIC_HOSTS ?? "").split(",").flatMap((entry) => { const host = hostOf(entry); return host === undefined ? [] : [host]; }), }),'
    substituteInPlace dist/main.js \
      --replace-fail 'async function opening(dataDir){let link=await ownerLink(dataDir);return link===void 0?"":`. Open ''${link}`}' 'async function opening(dataDir){let link=await ownerLink(dataDir);if(link!==void 0){let origin=(process.env.PI_ROAM_PUBLIC_ORIGIN??"").trim();if(origin===""){let host=(process.env.PI_ROAM_PUBLIC_HOSTS??"").split(",").map(s=>s.trim()).find(Boolean);if(host!==void 0)origin="https://"+host}if(origin!==""){origin=origin.endsWith("/")?origin.slice(0,-1):origin;try{let u=new URL(link);if(u.hostname==="127.0.0.1"||u.hostname==="localhost"||u.hostname==="[::1]")link=origin+u.pathname+u.search+u.hash}catch{}}}return link===void 0?"":`. Open ''${link}`}'
  '';

  postInstall = ''
    rm -f "$out/bin/pi-roam"
    cat > "$out/bin/pi-roam" <<EOF
    #!${pkgs.runtimeShell}
    exec ${nodejs}/bin/node "$out/lib/node_modules/@earendil-works/pi-roam/dist/pi-roam.js" "\$@"
    EOF
    chmod +x "$out/bin/pi-roam"
  '';

  meta = {
    description = "Pi Roam: one Pi per person";
    homepage = "https://pi.dev";
    mainProgram = "pi-roam";
  };
})
