{ pkgs, pi-dev-src }:

let
  packageJson = builtins.fromJSON (
    builtins.readFile (pi-dev-src + "/packages/coding-agent/package.json")
  );
  version = packageJson.version;
  releaseSource = pkgs.fetchzip {
    url = "https://github.com/earendil-works/pi/releases/download/v${version}/pi-${version}-source.tar.gz";
    hash = "sha256-Txev7CajUZAQXhNa2n3nJ/L6ZcrpquqQvvmrzl0h5ro=";
  };
in
pkgs.buildNpmPackage (finalAttrs: {
  pname = "pi-dev-coding-agent";
  inherit version;

  src = releaseSource;

  patches = [
    ./primary-selection.patch
    ./selection-padding.patch
  ];

  npmDepsHash = "sha256-2UCBDwDKauoDRtC9d2RieJQB4vBBOmf8jEuD5QaFK4k=";
  npmDepsFetcherVersion = 2;

  nodejs = pkgs.nodejs_24;

  nativeBuildInputs = with pkgs; [
    makeWrapper
    pkg-config
    python3
  ];

  buildInputs =
    with pkgs;
    [
      pixman
      cairo
      pango
      libjpeg
      giflib
      librsvg
    ]
    ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isDarwin [
      pkgs.apple-sdk_15
    ];

  # Ensure node_modules/.bin is in PATH for tsgo
  preBuild = ''
    export PATH="$PWD/node_modules/.bin:$PATH"

    # Skip model generation (needs network) - release source includes generated model files
    substituteInPlace packages/ai/package.json \
      --replace-fail '"build": "npm run generate-models && npm run build:offline"' '"build": "npm run build:offline"'
  '';

  npmBuildScript = "build";

  postFixup = ''
    wrapProgram $out/bin/pi --set-default PI_CLIPBOARD_OSC52 1 ${pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux "--prefix PATH : ${
      pkgs.lib.makeBinPath [
        pkgs.wl-clipboard
        pkgs.xclip
        pkgs.xsel
      ]
    }"}
  '';

  passthru.tests = {
    clipboard-forwarding = pkgs.runCommand "pi-dev-clipboard-forwarding-test" { } ''
      unset PI_CLIPBOARD_OSC52 SSH_CONNECTION SSH_CLIENT MOSH_CONNECTION
      export PI_CODING_AGENT_DIR="$TMPDIR/agent"
      export PI_OFFLINE=1
      ${finalAttrs.finalPackage}/bin/pi --no-session --no-extensions --extension ${pkgs.writeText "clipboard-forwarding.ts" ''
        export default function (pi) {
          pi.on("session_start", () => {
            process.exit(process.env.PI_CLIPBOARD_OSC52 === "1" ? 0 : 1);
          });
        }
      ''} -p "clipboard forwarding probe"
      touch "$out"
    '';
  }
  // pkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
    selection-copy =
      pkgs.runCommand "pi-dev-selection-copy-test" { nativeBuildInputs = [ pkgs.nodejs_24 ]; }
        ''
          node --test --test-name-pattern='display padding|selected indentation|unpadded content' \
            ${finalAttrs.finalPackage}/lib/pi-dev/packages/tui/test/tui-alt-screen.test.ts
          touch "$out"
        '';
    tmux-clipboard =
      pkgs.runCommand "pi-dev-tmux-clipboard-test"
        {
          nativeBuildInputs = [
            pkgs.python3
            pkgs.tmux
          ];
        }
        ''
          python3 ${./clipboard-tmux.test.py} ${finalAttrs.finalPackage}
          touch "$out"
        '';
  };

  installPhase = ''
    runHook preInstall

    mkdir -p $out/lib/pi-dev

    cp -r packages $out/lib/pi-dev/
    cp -r node_modules $out/lib/pi-dev/
    for link in "$out/lib/pi-dev/node_modules/"* "$out/lib/pi-dev/node_modules/@earendil-works/"*; do
      [ -L "$link" ] && [ ! -e "$link" ] && rm "$link"
    done
    cp package.json $out/lib/pi-dev/

    mkdir -p $out/bin
    cat > $out/bin/pi << EOF
    #!/usr/bin/env node
    import("$out/lib/pi-dev/packages/coding-agent/dist/cli.js");
    EOF

    chmod +x $out/bin/pi

    ln -s $out/bin/pi $out/bin/p

    runHook postInstall
  '';
})
