{
  pkgs,
  extensions-src,
  pi-dev-src,
  pi-dev,
}:

let
  pnpm = pkgs.pnpm_10;
  nodejs = pkgs.nodejs_24;

  piVersion =
    (builtins.fromJSON (builtins.readFile (pi-dev-src + "/packages/coding-agent/package.json")))
    .version;

  extSrc = pkgs.lib.cleanSourceWith {
    src = extensions-src + "/extensions";
    filter =
      p: _t:
      let
        name = baseNameOf p;
      in
      !builtins.elem name [
        "node_modules"
        "dist"
        ".direnv"
        ".devenv"
      ];
  };

  buildScript = pkgs.writeText "build-extension.mjs" (
    builtins.readFile (extensions-src + "/nix/scripts/build.mjs")
  );
in
pkgs.stdenvNoCC.mkDerivation (finalAttrs: {
  pname = "pi-dev-extensions";
  version = "1.0.0";

  src = extSrc;

  nativeBuildInputs = [
    nodejs
    pnpm
    pkgs.pnpmConfigHook
  ];

  pnpmDeps = pkgs.fetchPnpmDeps {
    inherit (finalAttrs) pname version src;
    inherit pnpm;
    fetcherVersion = 3;
    hash = "sha256-4/pgwJeP0aqaG2aoogwMBNyJh7FRGu1KMncoaW+KAQY=";
  };

  buildPhase = ''
    runHook preBuild

    declaredVersion=$(node -p "JSON.parse(require('fs').readFileSync('package.json', 'utf8')).devDependencies['@earendil-works/pi-coding-agent']")
    if [ "${piVersion}" != "$declaredVersion" ]; then
      echo "ERROR: pi-dev version mismatch (input: ${piVersion}, declared: $declaredVersion)" >&2
      exit 1
    fi

    for dir in */; do
      [ -f "$dir/index.ts" ] && echo "Building $dir" && (cd "$dir" && node ${buildScript})
    done

    runHook postBuild
  '';

  # Runs after the build so the CLI end-to-end test loads the bundled
  # extension in the pi release this flake ships.
  doCheck = true;
  checkPhase = ''
    runHook preCheck

    export HOME=$TMPDIR
    (
      cd cursor-provider
      ../node_modules/.bin/tsc --project tsconfig.json
      PI_E2E_BIN=${pi-dev}/bin/pi ../node_modules/.bin/vitest run
    )

    runHook postCheck
  '';

  installPhase = ''
        runHook preInstall

        for dir in */; do
          if [ -f "$dir/dist/index.js" ]; then
            mkdir -p "$out/$dir"
            cp -r "$dir"/{dist,package.json} "$out/$dir/"

            extraFiles=$(node -e '
              const fs = require("fs");
              const path = process.argv[1];
              const pkg = JSON.parse(fs.readFileSync(path, "utf8"));
              for (const file of pkg.files ?? []) console.log(file);
            ' "$dir/package.json")

            if [ -n "$extraFiles" ]; then
              while IFS= read -r file; do
                [ -n "$file" ] || continue
                cp -r "$dir/$file" "$out/$dir/"
              done <<EOF
    $extraFiles
    EOF
            fi
          fi
        done

        runHook postInstall
  '';
})
