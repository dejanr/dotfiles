{
  pkgs,
  lib,
  config,
  inputs,
  ...
}:

with lib;
let
  cfg = config.modules.home.secrets.agenix;

in
{
  options.modules.home.secrets.agenix = {
    enable = mkEnableOption "agenix";
    identityPaths = mkOption {
      type = types.listOf types.str;
      default = [ "${config.home.homeDirectory}/.ssh/agenix" ];
      description = "SSH private keys used to decrypt agenix secrets.";
    };
  };

  config = mkIf cfg.enable {
    age.identityPaths = cfg.identityPaths;
    age.secrets.anthropic_api_key.file = ../../../secrets/anthropic_api_key.age;
    age.secrets.aiand_api_key.file = ../../../secrets/aiand_api_key.age;
    age.secrets.deepseek_api_key.file = ../../../secrets/deepseek_api_key.age;
    age.secrets.groq_api_key.file = ../../../secrets/groq_api_key.age;
    age.secrets.gemini_api_key.file = ../../../secrets/gemini_api_key.age;
    age.secrets.elevenlabs_api_key.file = ../../../secrets/elevenlabs_api_key.age;
    age.secrets.exa_api_key.file = ../../../secrets/exa_api_key.age;
    age.secrets.huggingface_api_key.file = ../../../secrets/huggingface_api_key.age;
    age.secrets.openai_api_key.file = ../../../secrets/openai_api_key.age;
    age.secrets.tenstorrent_api_key.file = ../../../secrets/tenstorrent_api_key.age;
    age.secrets.fireworks_api_key.file = ../../../secrets/fireworks_api_key.age;
    age.secrets.gh_token.file = ../../../secrets/gh_token.age;
    age.secrets.jira_api_token.file = ../../../secrets/jira_api_token.age;
  };
}
