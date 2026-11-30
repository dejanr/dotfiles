{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.modules.home.cli.tuicr;
  toml = pkgs.formats.toml { };
  colors = config.lib.stylix.colors;
  tint = (import ../../../utils/colors.nix { inherit lib; }).tint colors.base00;
  muted = tint 55 colors.base05;

  palette = with colors.withHashtag; {
    panel_bg = base00;
    bg_highlight = base02;
    fg_primary = base05;
    fg_secondary = tint 85 colors.base05;
    fg_dim = muted;

    diff_add = base0B;
    diff_add_bg = tint 20 colors.base0B;
    diff_del = base08;
    diff_del_bg = tint 20 colors.base08;
    diff_context = base05;
    diff_hunk_header = base0D;
    expanded_context_fg = muted;
    syntax_add_bg = tint 16 colors.base0B;
    syntax_del_bg = tint 16 colors.base08;

    file_added = base0B;
    file_modified = base0A;
    file_deleted = base08;
    file_renamed = base0E;
    reviewed = base0B;
    pending = base0A;

    comment_note = base0D;
    comment_suggestion = base0C;
    comment_issue = base08;
    comment_praise = base0B;

    border_focused = base0D;
    border_unfocused = base03;
    status_bar_bg = base01;
    cursor_color = base09;
    cursor_line_bg = base02;
    branch_name = base0E;
    help_indicator = muted;

    message_info_fg = base00;
    message_info_bg = base0D;
    message_warning_fg = base00;
    message_warning_bg = base0A;
    message_error_fg = base00;
    message_error_bg = base08;
    update_badge_fg = base00;
    update_badge_bg = base09;
    mode_fg = base00;
    mode_bg = base0C;
  };
in
{
  options.modules.home.cli.tuicr = {
    enable = lib.mkEnableOption "tuicr terminal code review";
    package = lib.mkPackageOption pkgs "tuicr" { };
    settings = lib.mkOption {
      type = toml.type;
      default = { };
      description = "tuicr settings written to config.toml.";
    };
  };

  config = lib.mkIf cfg.enable {
    home.packages = [ cfg.package ];

    modules.home.cli.tuicr.settings = {
      theme = lib.mkDefault "stylix";
      transparent_background = lib.mkDefault false;
      no_update_check = lib.mkDefault true;
    };

    xdg.configFile = {
      "tuicr/config.toml".source = toml.generate "tuicr-config.toml" cfg.settings;
      "tuicr/themes/stylix.toml".source = toml.generate "tuicr-stylix.toml" palette;
    };
  };
}
