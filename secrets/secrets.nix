let
  agenixKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILPvj/ZE/vb6CWIhmcHgYtm0qryvK/3whB8RZ68tzqFk";
  burdaKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKpUACVodxHSbI3hAFm8t4YypQPoAuEyPzQA6JUIFZEr dejan.ranisavljevic@burda-forward.de";
  frameworkHostKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIM1kEkLAbGZb9u9IiXpV/q92dRnmW3xm8Ysn0QdHp++D root@framework";

  omegaHostKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIF6ET1MKGrF6AQIJbwWui9N7jbUAuBkfCvqyiiCrBN88";
  theoryHostKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGPJLlAipoTli01IW2y40NIO9sVDlIISux1KsgDqAWOD root@theory";

  userKeys = [
    agenixKey
    burdaKey
  ];
  caddyKeys = userKeys ++ [ frameworkHostKey ];
in
{
  "anthropic_api_key.age".publicKeys = userKeys;
  "aiand_api_key.age".publicKeys = userKeys;
  "deepseek_api_key.age".publicKeys = userKeys;
  "groq_api_key.age".publicKeys = userKeys;
  "gemini_api_key.age".publicKeys = userKeys;
  "qutebrowser_quickmarks.age".publicKeys = userKeys;
  "qutebrowser_bookmarks_personal.age".publicKeys = userKeys;
  "qutebrowser_bookmarks_work.age".publicKeys = userKeys;
  "elevenlabs_api_key.age".publicKeys = userKeys;
  "exa_api_key.age".publicKeys = userKeys;
  "huggingface_api_key.age".publicKeys = userKeys;
  "openai_api_key.age".publicKeys = userKeys;
  "tenstorrent_api_key.age".publicKeys = userKeys;
  "fireworks_api_key.age".publicKeys = userKeys;
  "gh_token.age".publicKeys = userKeys;
  "jira_api_token.age".publicKeys = userKeys;
  "jira_env.age".publicKeys = userKeys;
  "navidrome_credentials.age".publicKeys = userKeys;
  "burda_sentry_cli_token.age".publicKeys = userKeys;

  "attic_framework_server.age".publicKeys = [
    agenixKey
    frameworkHostKey
  ];
  "attic_omega_server.age".publicKeys = [
    agenixKey
    omegaHostKey
  ];

  "caddy_local_root_key.age".publicKeys = caddyKeys;
  "work_hosts.age".publicKeys = caddyKeys ++ [ theoryHostKey ];
}
