{
  pkgs,
  lib,
  config,
  inputs,
  ...
}:

with lib;
let
  cfg = config.modules.home.cli.pi-dev;
  jsonFormat = pkgs.formats.json { };

  drawMcp = inputs.draw.packages.${pkgs.stdenv.hostPlatform.system}.draw-mcp;
  mcpServers =
    optionalAttrs config.modules.apps.draw.enable {
      draw = {
        command = getExe' drawMcp "draw-mcp";
        description = "Create and edit Draw diagrams in the current workspace.";
      };
    }
    // optionalAttrs cfg.mcp.excalidrawz.enable {
      excalidrawz = {
        url = cfg.mcp.excalidrawz.url;
        description = "Draw and edit diagrams in the running ExcalidrawZ app.";
      };
    }
    // optionalAttrs cfg.mcp.radius.enable {
      radius = {
        url = "https://radius.pi.dev/mcp";
        auth.provider = "radius";
      };
    };

  pi-dev-src = inputs.pi-dev;

  packageJson = builtins.fromJSON (
    builtins.readFile (inputs.pi-dev + "/packages/coding-agent/package.json")
  );

  piDevPkg = import ./pi-dev/nix/package.nix;
  piDev = piDevPkg { inherit pkgs pi-dev-src; };

  piDevExtensionsPkg = inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.pi-dev-extensions;
  piDevDs4Pkg = inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.pi-dev-ds4;
  piCursorProviderPkg = inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.pi-cursor-provider;
  piUsageBarsPkg = inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.pi-usage-bars;
  piExtensionsPkg = pkgs.runCommand "pi-extensions" { } ''
    mkdir -p $out
    for path in ${piDevExtensionsPkg}/*; do
      ln -s "$path" "$out/$(basename "$path")"
    done
    ln -s ${piCursorProviderPkg} $out/cursor-provider
    ln -s ${piUsageBarsPkg} $out/usage-bars
    ${optionalString pkgs.stdenv.hostPlatform.isDarwin "ln -s ${piDevDs4Pkg} $out/ds4-runtime"}
  '';

  promptFiles = builtins.readDir ./pi-dev/prompts;
  prompts = filterAttrs (n: v: v == "regular" && hasSuffix ".md" n) promptFiles;

  settings = {
    theme = "dark";
    lastChangelogVersion = packageJson.version;
    defaultProvider = "cursor";
    defaultModel = "claude-opus-5-5";
    defaultThinkingLevel = "high";
    defaultTools = [ "+codemode" ];
    extensions = cfg.extraExtensions;
  }
  // optionalAttrs cfg.figma-bridge.enable {
    packages = [ "${pkgs.figma-bridge}/lib/node_modules/figma-bridge-cli" ];
  };

  tenstorrentModels = {
    tenstorrent = {
      baseUrl = "https://console.tenstorrent.com/v1";
      api = "tenstorrent-openai";
      apiKey = "TENSTORRENT_API_KEY";
      models = [
        {
          id = "deepseek-ai/DeepSeek-R1-0528";
          name = "DeepSeek R1 0528 (Tenstorrent)";
          reasoning = true;
          thinkingLevelMap = {
            minimal = null;
            low = null;
            medium = null;
            high = "high";
            xhigh = "max";
          };
          compat = {
            supportsDeveloperRole = false;
            thinkingFormat = "deepseek";
            requiresReasoningContentOnAssistantMessages = true;
          };
        }
      ];
    };
  };

  vllmModels = {
    vllm = {
      baseUrl = "http://localhost:8080/v1";
      api = "openai-completions";
      apiKey = "vllm";
      compat = {
        supportsDeveloperRole = false;
        supportsReasoningEffort = false;
        supportsStore = false;
        supportsStrictMode = false;
        maxTokensField = "max_tokens";
        thinkingFormat = "qwen-chat-template";
      };
      models = [ ];
    };
  };

  llamaCppModels = {
    llama-cpp = {
      baseUrl = cfg.providers.llama-cpp.baseUrl;
      api = "openai-completions";
      apiKey = "llama-cpp";
      compat = {
        supportsDeveloperRole = false;
        supportsReasoningEffort = false;
        supportsStore = false;
        supportsStrictMode = false;
        maxTokensField = "max_tokens";
        thinkingFormat = "qwen-chat-template";
      };
      models = [
        {
          id = "qwen3.6-27b-mtp";
          name = "Qwen3.6 27B MTP Q4_K_M (llama.cpp)";
          reasoning = true;
          input = [ "text" ];
          contextWindow = 100000;
          maxTokens = 8192;
          cost = {
            input = 0;
            output = 0;
            cacheRead = 0;
            cacheWrite = 0;
          };
        }
      ];
    };
  };

  halogenModels = {
    halogen = {
      baseUrl = cfg.providers.halogen.baseUrl;
      api = "openai-completions";
      apiKey = "halogen";
      compat = {
        supportsDeveloperRole = false;
        supportsReasoningEffort = true;
        supportsStore = false;
        supportsStrictMode = false;
        supportsUsageInStreaming = true;
        maxTokensField = "max_tokens";
        thinkingFormat = "qwen";
        requiresReasoningContentOnAssistantMessages = true;
      };
      models = [
        {
          id = "halogen-qwen3.8-flash-next";
          name = "Qwen3.8 Flash Next (Halogen)";
          reasoning = true;
          thinkingLevelMap = {
            minimal = "low";
            low = "low";
            medium = "medium";
            high = "xhigh";
            xhigh = "xhigh";
          };
          input = [ "text" ];
          contextWindow = cfg.providers.halogen.contextWindow;
          maxTokens = cfg.providers.halogen.maxTokens;
          cost = {
            input = 0;
            output = 0;
            cacheRead = 0;
            cacheWrite = 0;
          };
        }
      ];
    };
  };

  aiandModels = {
    aiand = {
      baseUrl = "https://api.aiand.com/v1";
      api = "openai-completions";
      apiKey = "AIAND_API_KEY";
      compat = {
        supportsDeveloperRole = false;
        supportsStore = false;
        supportsStrictMode = false;
      };
      models = [
        {
          id = "qwen/qwen3.5-9b";
          name = "Qwen3.5 9B (ai&)";
          reasoning = true;
          thinkingLevelMap.off = "none";
          input = [
            "text"
            "image"
          ];
          contextWindow = 262144;
          maxTokens = 32768;
          cost = {
            input = 0.1;
            output = 0.15;
            cacheRead = 0;
            cacheWrite = 0;
          };
        }
        {
          id = "google/gemma-3-27b-it";
          name = "Gemma 3 27B IT (ai&)";
          input = [
            "text"
            "image"
          ];
          contextWindow = 131072;
          maxTokens = 16384;
          cost = {
            input = 0.08;
            output = 0.16;
            cacheRead = 0;
            cacheWrite = 0;
          };
        }
      ];
    };
  };

  customProviders =
    optionalAttrs cfg.providers.tenstorrent.enable tenstorrentModels
    // optionalAttrs cfg.providers.aiand.enable aiandModels
    // optionalAttrs cfg.providers.vllm.enable vllmModels
    // optionalAttrs cfg.providers.llama-cpp.enable llamaCppModels
    // optionalAttrs cfg.providers.halogen.enable halogenModels;

  keybindings = {
    cursorUp = [
      "up"
    ];
    cursorDown = [
      "down"
    ];
    cursorLeft = [
      "left"
    ];
    cursorRight = [
      "right"
    ];
    toggleThinking = [
      "ctrl+t"
    ];
  };

in
{
  options.modules.home.cli.pi-dev = {
    enable = mkEnableOption "pi-dev coding agent";
    figma-bridge.enable = mkEnableOption "the pinned Figma Bridge CLI and Pi package";

    extraExtensions = mkOption {
      type = types.listOf types.path;
      default = [ ];
      description = "Additional Pi extensions supplied by other modules.";
    };

    mcp.excalidrawz = {
      enable = mkEnableOption "ExcalidrawZ MCP server for the local app";
      url = mkOption {
        type = types.str;
        default = "http://127.0.0.1:8490/mcp";
        description = "Streamable HTTP endpoint of the running ExcalidrawZ app.";
      };
    };

    mcp.radius.enable = mkEnableOption "Radius MCP using Pi's Radius login";

    providers.tenstorrent.enable = mkEnableOption "Tenstorrent models for pi-dev";
    providers.aiand.enable = mkEnableOption "ai& models for pi-dev";
    providers.vllm.enable = mkEnableOption "local vLLM models for pi-dev";
    providers.halogen = {
      enable = mkEnableOption "local Halogen models for pi-dev";
      baseUrl = mkOption {
        type = types.str;
        default = "http://127.0.0.1:${toString config.modules.home.cli.halogen.port}/v1";
        defaultText = literalExpression ''"http://127.0.0.1:''${toString config.modules.home.cli.halogen.port}/v1"'';
        description = "OpenAI-compatible Halogen server base URL.";
      };
      contextWindow = mkOption {
        type = types.ints.positive;
        default = config.modules.home.cli.halogen.contextSize;
        defaultText = literalExpression "config.modules.home.cli.halogen.contextSize";
        description = "Context window matching the Halogen server configuration.";
      };
      maxTokens = mkOption {
        type = types.ints.positive;
        default = config.modules.home.cli.halogen.maxTokens;
        defaultText = literalExpression "config.modules.home.cli.halogen.maxTokens";
        description = "Output token limit matching the Halogen server configuration.";
      };
    };
    providers.llama-cpp = {
      enable = mkEnableOption "local llama.cpp models for pi-dev";
      baseUrl = mkOption {
        type = types.str;
        default = "http://localhost:8181/v1";
        description = "OpenAI-compatible llama.cpp server base URL.";
      };
    };
  };

  config = mkIf cfg.enable {
    home.packages = [
      piDev
      pkgs.beads
    ]
    ++ optionals pkgs.stdenv.hostPlatform.isDarwin [
      piDevDs4Pkg
    ]
    ++ optional cfg.figma-bridge.enable pkgs.figma-bridge;

    # The provider log is mode 0600 and contains prompts and tool output.
    # Remove these once a stall has been captured.
    home.sessionVariables = {
      PI_CURSOR_PROVIDER_DEBUG = "1";
      PI_CURSOR_PROVIDER_DEBUG_FILE = "${config.home.homeDirectory}/.pi/agent/cursor-provider-debug.log";
    };

    home.file = {
      ".pi/agent/settings.json".source = jsonFormat.generate "settings.json" settings;
      # ".pi/agent/keybindings.json".source = jsonFormat.generate "keybindings.json" keybindings;
      ".pi/agent/AGENTS.md".source = ./agents/AGENTS.md;
      ".pi/agent/extensions".source = piExtensionsPkg;
      ".pi/agent/skills".source = ./pi-dev/skills;
      ".pi/agent/themes/dejanr.json".source = ./pi-dev/themes/dejanr.json;
    }
    // optionalAttrs (mcpServers != { }) {
      ".pi/agent/mcp.json".source = jsonFormat.generate "mcp.json" { inherit mcpServers; };
    }
    // optionalAttrs (customProviders != { }) {
      ".pi/agent/models.json".source = jsonFormat.generate "models.json" {
        providers = customProviders;
      };
    }
    // (mapAttrs' (
      name: _:
      nameValuePair ".pi/agent/prompts/${name}" {
        source = ./pi-dev/prompts/${name};
      }
    ) prompts);
  };
}
