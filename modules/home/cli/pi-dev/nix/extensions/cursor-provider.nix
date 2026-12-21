{ pkgs }:

let
  upstreamSrc = pkgs.fetchFromGitHub {
    owner = "offbynan";
    repo = "pi-cursor-provider";
    rev = "a89ac0ff34d1d6209f5a40a0b362cce0eea5915c";
    hash = "sha256-yewdodOFSeG6SHQ6Mpi10j57LYcLD6WzIAFro6p3xAc=";
  };

  grok47Models =
    map
      (effort: {
        id = "grok-4.7-${effort}";
        name = "Grok 4.7";
        reasoning = true;
        contextWindow = 256000;
        maxTokens = 64000;
      })
      [
        "low"
        "medium"
        "high"
        "xhigh"
      ];

  packageJson = builtins.fromJSON (builtins.readFile (upstreamSrc + "/package.json"));
  buildPackageJson = packageJson // {
    dependencies = {
      "@bufbuild/protobuf" = "2.11.0";
    };
    devDependencies = { };
    peerDependencies = { };
  };
  runtimePackageJson = packageJson // {
    pi = packageJson.pi // {
      extensions = [ "./dist/index.js" ];
    };
  };

  packageJsonFile = pkgs.writeText "pi-cursor-provider-package.json" (
    builtins.toJSON buildPackageJson
  );
  runtimePackageJsonFile = pkgs.writeText "pi-cursor-provider-runtime-package.json" (
    builtins.toJSON runtimePackageJson
  );
  packageLockFile = pkgs.writeText "pi-cursor-provider-package-lock.json" (
    builtins.toJSON {
      name = packageJson.name;
      version = packageJson.version;
      lockfileVersion = 3;
      requires = true;
      packages = {
        "" = {
          name = packageJson.name;
          version = packageJson.version;
          license = packageJson.license;
          dependencies = buildPackageJson.dependencies;
        };
        "node_modules/@bufbuild/protobuf" = {
          version = "2.11.0";
          resolved = "https://registry.npmjs.org/@bufbuild/protobuf/-/protobuf-2.11.0.tgz";
          integrity = "sha512-sBXGT13cpmPR5BMgHE6UEEfEaShh5Ror6rfN3yEK5si7QVrtZg8LEPQb0VVhiLRUslD2yLnXtnRzG035J/mZXQ==";
          license = "(Apache-2.0 AND BSD-3-Clause)";
        };
      };
    }
  );

  src = pkgs.runCommand "pi-cursor-provider-source" { } ''
    cp -r ${upstreamSrc} $out
    chmod -R u+w $out
    cp ${packageJsonFile} $out/package.json
    cp ${packageLockFile} $out/package-lock.json
  '';
in
pkgs.buildNpmPackage {
  pname = "pi-cursor-provider";
  inherit (packageJson) version;
  inherit src;
  patches = [
    ./cursor-provider/mcp-state.patch
    ./cursor-provider/terminal-output.patch
    ./cursor-provider/missing-blob.patch
    ./cursor-provider/stall-recovery.patch
  ];
  doCheck = true;

  npmDepsHash = "sha256-N2Uz6ZbWTvBOYdiYl6zJUoZfyIJRg3KsJj+xYp3Bg48=";
  npmDepsFetcherVersion = 2;

  nodejs = pkgs.nodejs_24;
  nativeBuildInputs = [ pkgs.esbuild ];

  postPatch = ''
    cp ${./cursor-provider/mcp-state.ts} mcp-state.ts
    cp ${./cursor-provider/mcp-state.test.ts} mcp-state.test.ts
    cp ${./cursor-provider/terminal-output.test.ts} terminal-output.test.ts
    cp ${./cursor-provider/missing-blob.test.ts} missing-blob.test.ts
    cp ${./cursor-provider/stall-recovery.test.ts} stall-recovery.test.ts

    substituteInPlace index.ts \
      --replace-fail 'const processed = skipDedup' \
        'rawModels = [
          ...rawModels,
          ...${builtins.toJSON grok47Models}.filter(
            (model) => !rawModels.some(({ id }) => id === model.id),
          ),
        ];
        const processed = skipDedup' \
      --replace-fail '"cursor-grok-4.6":' \
        '"grok-4.7": { input: 2, output: 6, cacheRead: 0.5, cacheWrite: 0 },
        "cursor-grok-4.6":'
  '';

  buildPhase = ''
    runHook preBuild

    esbuild index.ts \
      --bundle \
      --platform=node \
      --format=esm \
      --target=node22 \
      --outfile=dist/index.js

    runHook postBuild
  '';

  checkPhase = ''
    runHook preCheck

    for test in mcp-state terminal-output missing-blob stall-recovery; do
      esbuild "$test.test.ts" \
        --bundle \
        --platform=node \
        --format=esm \
        --target=node22 \
        --outfile="dist/$test.test.mjs"
    done
    node --test dist/mcp-state.test.mjs dist/terminal-output.test.mjs dist/missing-blob.test.mjs dist/stall-recovery.test.mjs

    runHook postCheck
  '';

  installPhase = ''
    runHook preInstall

    mkdir -p $out/dist
    cp dist/index.js h2-bridge.mjs $out/dist/
    cp README.md LICENSE $out/
    cp ${runtimePackageJsonFile} $out/package.json

    runHook postInstall
  '';

  meta = {
    description = packageJson.description;
    homepage = packageJson.homepage;
    license = pkgs.lib.licenses.mit;
  };
}
