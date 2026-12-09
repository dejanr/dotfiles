{
  colors,
  tmuxNewWorktree,
  tmuxOpenNvimLink,
}:
let
  grokPane = "#{||:#{==:#{pane_current_command},grok},#{==:#{pane_current_command},agent-host}}";
  grokLabel = "#{?#{!=:#{@grok_topic},},grok - #{qh:@grok_topic},#W}";
  piLabel = "#{?#{!=:#{@pi_topic},},pi - #{qh:@pi_topic},#W}";
  windowLabel = "#{?${grokPane},${grokLabel},${piLabel}}";
  grokWindowFlag = option: "#{m:*1*,#{P:#{?${grokPane},#{${option}},}}}";
  windowRunning = "#{||:#{==:#{@pi_running},1},${grokWindowFlag "@grok_pane_running"}}";
  windowUnread = "#{||:#{==:#{@pi_unread},1},${grokWindowFlag "@grok_unread"}}";
  isReviewWindow = "#{==:#{window_name},diff}";
  reviewTab =
    style:
    "#{?${isReviewWindow},#[range=window|#{window_index} ${style}] diff#{?pane_current_path, - #{b;qh:pane_current_path},} #[norange default],}";
in
''
  # Timing
  set -sg repeat-time 600
  set -g display-time 4000

  # Emacs keys in command prompt
  set -g status-keys emacs

  # Clipboard (OSC 52)
  set -g set-clipboard on

  # Allow passthrough for terminal sequences (images, sync rendering)
  set -g allow-passthrough on

  # Extended keys (Ctrl+Shift combos)
  set -g extended-keys on
  set -g extended-keys-format csi-u

  # Terminal features with synchronized rendering
  set -as terminal-features ',xterm-ghostty:RGB:clipboard:strikethrough:usstyle:overline:sync:hyperlinks'
  set -as terminal-features ',monstar:RGB:clipboard:strikethrough:usstyle:overline:sync:hyperlinks'
  set -as terminal-features ',xterm-kitty:hyperlinks'
  set -as terminal-features ',xterm-256color:hyperlinks'
  set -as terminal-features ',tmux-256color:RGB:clipboard:strikethrough:usstyle:overline:sync:hyperlinks'

  # True color and undercurl support
  set -as terminal-overrides ',*:Tc'
  set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
  set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'

  # Reduce redraw frequency and flicker
  set -sg status-interval 5
  set -g remain-on-exit off

  # Don't wrap searches
  set -g wrap-search off

  # Pane base index (windows use baseIndex from HM)
  set -g pane-base-index 1

  unbind -q C-r
  bind -N "Reload tmux config" z source-file ~/.config/tmux/tmux.conf \; display "Reloaded tmux.conf"
  bind -N "Zoom pane" Z resize-pane -Z

  # Splitting (preserve path)
  bind v split-window -h -p 30 -c "#{pane_current_path}"
  bind s split-window -v -p 30 -c "#{pane_current_path}"
  bind S choose-session

  # Window bindings
  bind C-s last-window

  # demo-it shortcuts
  bind -N "demo-it next" Space run-shell -b 'out=$("''${DEMO_IT_PATH:-demo-it}" next 2>&1); code=$?; [ "$code" -eq 0 ] || tmux display-message "demo-it next failed: $(printf "%s" "$out" | tr "\n" " ")"'
  bind -N "demo-it prev" BSpace run-shell -b 'out=$("''${DEMO_IT_PATH:-demo-it}" prev 2>&1); code=$?; [ "$code" -eq 0 ] || tmux display-message "demo-it prev failed: $(printf "%s" "$out" | tr "\n" " ")"'

  bind < swap-window -t :-
  bind > swap-window -t :+
  bind -r ( select-window -t :-
  bind -r ) select-window -t :+
  bind Tab next-window
  bind X kill-window
  bind E respawn-window
  unbind ,
  bind R command-prompt "rename-window '%%'"
  unbind .
  bind M command-prompt "move-window '%%'"
  bind -r n previous-window
  bind -r m next-window

  unbind Up
  unbind Right
  unbind Down
  unbind Left

  # Direct pane selection
  bind 1 select-pane -t 1
  bind 2 select-pane -t 2
  bind 3 select-pane -t 3
  bind 4 select-pane -t 4
  bind 5 select-pane -t 5
  bind 6 select-pane -t 6
  bind 7 select-pane -t 7
  bind 8 select-pane -t 8
  bind 9 select-pane -t 9

  # Activity (disabled to reduce flicker)
  setw -g monitor-activity off
  set -g visual-activity off
  set -g focus-events on
  set -g visual-bell off
  set -g visual-silence off

  # Autorename
  setw -g automatic-rename on

  # New window
  bind c new-window

  set -gq mouse-hyperlink-hover on

  bind -T root MouseDown1Pane if-shell -F '#{mouse_hyperlink}' {
    run-shell -b '${tmuxOpenNvimLink}/bin/tmux-open-nvim-link #{q:mouse_pane} #{q:mouse_hyperlink}'
  } {
    select-pane -t =
    send-keys -M
  }

  bind -T root C-S-MouseUp1Pane if-shell -F '#{mouse_hyperlink}' {
    run-shell -b '${tmuxOpenNvimLink}/bin/tmux-open-nvim-link #{q:mouse_pane} #{q:mouse_hyperlink}'
  } {
    run-shell -b '${tmuxOpenNvimLink}/bin/tmux-open-nvim-link #{q:mouse_pane} --from-line #{mouse_x} #{q:mouse_line}'
  }

  # Copy mode (vi bindings)
  bind -T copy-mode-vi v send-keys -X begin-selection
  bind -T copy-mode-vi C-v send-keys -X rectangle-toggle
  bind -T copy-mode-vi y send-keys -X copy-selection
  bind -T copy-mode-vi H send-keys -X start-of-line
  bind -T copy-mode-vi L send-keys -X end-of-line
  bind -T choice-mode-vi h send-keys -X tree-collapse
  bind -T choice-mode-vi l send-keys -X tree-expand
  bind -T choice-mode-vi H send-keys -X tree-collapse-all
  bind -T choice-mode-vi L send-keys -X tree-expand-all
  bind -T copy-mode-emacs MouseDragEnd1Pane send-keys -X copy-pipe-and-cancel
  bind -T copy-mode-vi MouseDragEnd1Pane send-keys -X copy-pipe-and-cancel

  unbind [
  unbind p
  unbind f
  bind p paste-buffer
  bind -N "new git worktree window" f command-prompt -p "Worktree idea" 'set-option -gq @new_worktree_description "%%%" ; run-shell -b -c "#{pane_current_path}" "${tmuxNewWorktree}/bin/tmux-new-worktree --from-tmux-option \"#{pane_current_path}\""'

  # Terminal keys
  set-window-option -g xterm-keys on

  # Statusline using theme colors
  set -g message-style "fg=#${colors.base00},bg=#${colors.base04}"
  set -g message-command-style "fg=#${colors.base00},bg=#${colors.base04}"
  set -g pane-border-style "fg=#${colors.base03}"
  set -g pane-active-border-style "fg=#${colors.base0D}"
  set -g status "on"
  set -g status-justify "left"
  set -g status-style "fg=#${colors.base04},bg=#${colors.base00}"
  set -g status-left-length "100"
  set -g status-right-length "100"
  set -g status-left-style NONE
  set -g status-right-style NONE
  set -g status-left "#[fg=#${colors.base00},bg=#${colors.base0D},bold] #h / #S "
  set -g status-right '#{W:${reviewTab "fg=#${colors.base04}"},${reviewTab "fg=#${colors.base05} bg=#${colors.base04} bold"}}'
  setw -g window-status-activity-style "underscore,fg=#${colors.base04},bg=#${colors.base00}"
  setw -g window-status-separator ""
  setw -g window-status-style "NONE,fg=#${colors.base04},bg=#${colors.base00}"
  setw -g window-status-current-style "none"
  setw -g window-status-format "#{?${isReviewWindow},,#[default] #{?${windowRunning},#[fg=#${colors.base09}]● #[default],#{?${windowUnread},#[fg=#${colors.base08}]● #[default],}}#I | ${windowLabel} #F }"
  setw -g window-status-current-format "#{?${isReviewWindow},,#[fg=#${colors.base05} bg=#${colors.base04} bold] #{?${windowRunning},#[fg=#${colors.base09}#,bg=#${colors.base04}#,nobold]● #[fg=#${colors.base05}#,bg=#${colors.base04}#,bold],#{?${windowUnread},#[fg=#${colors.base08}#,bg=#${colors.base04}#,nobold]● #[fg=#${colors.base05}#,bg=#${colors.base04}#,bold],}}#I | ${windowLabel} #F }"

  set-hook -g client-focus-in 'set-window-option @pi_unread 0'
  set-hook -g after-select-window 'set-window-option @pi_unread 0'
  set-hook -g after-select-pane 'set-window-option @pi_unread 0'
  set-hook -g client-focus-in[1] 'set-option -pq @grok_unread 0'
  set-hook -g after-select-window[1] 'set-option -pq @grok_unread 0'
  set-hook -g after-select-pane[1] 'set-option -pq @grok_unread 0'

  set-option -g update-environment "DISPLAY KRB5CCNAME MSYSTEM SSH_ASKPASS SSH_AUTH_SOCK SSH_AGENT_PID SSH_CONNECTION WINDOWID XAUTHORITY WAYLAND_DISPLAY XDG_RUNTIME_DIR DIRENV_DIFF DIRENV_DIR DIRENV_WATCHES"

  # direnv cleanup
  set-environment -gu DIRENV_DIFF
  set-environment -gu DIRENV_DIR
  set-environment -gu DIRENV_WATCHES
  set-environment -gu DIRENV_LAYOUT
''
