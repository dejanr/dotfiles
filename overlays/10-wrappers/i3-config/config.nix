{
  kitty,
  useDejliBrowser ? false,
  mbpBrowserKey ? false,
}:
''
  set $term ghostty +new-window

  smart_gaps on
  smart_borders on
  gaps inner 2
  gaps outer 1

  smart_borders on

  # === PERFORMANCE ===
  # Disable title bars (faster rendering)
  default_border pixel 1
  default_floating_border pixel 1
  # Reduce redraws
  force_display_urgency_hint 500 ms

  # Constants
  set $mod Mod4
  set $alt Mod1

  set $base00 #181818
  set $base01 #10151b
  set $base02 #383838
  set $base03 #585858
  set $base04 #b8b8b8
  set $base05 #d8d8d8
  set $base06 #e8e8e8
  set $base07 #f8f8f8
  set $base08 #ab4642
  set $base09 #dc9656
  set $base0A #f7ca88
  set $base0B #a1b56c
  set $base0C #86c1b9
  set $base0D #98d1ce
  set $base0E #ba8baf
  set $base0F #a16946

  set $workspace1 "1: "
  set $workspace2 "2: "
  set $workspace3 "3: "
  set $workspace4 "4: "
  set $workspace5 "5: "
  set $workspace6 "6: "
  set $workspace7 "7: "
  set $workspace8 "8: "
  set $workspace9 "9: "
  set $workspace10 "10: "
  set $workspace11 "11: "

  set $monitor1 "DispayPort-2"
  set $monitor2 "HDMI-A-0"

  # General Configuration
  font pango:PragmataPro 9
  floating_modifier $mod
  hide_edge_borders both
  new_window none

  # change container layout (stacked, tabbed, default)
  # bindsym $mod+Shift+u layout tabbed
  # bindsym $mod+Shift+y layout default

  # Window-Related Bindings
  bindsym $mod+q kill
  bindsym $mod+h focus left
  bindsym $mod+j focus down
  bindsym $mod+k focus up
  ${if mbpBrowserKey then ''
  bindsym $mod+l exec --no-startup-id wm-browser-key l "focus right"
  bindsym $mod+t exec --no-startup-id wm-browser-key t
  '' else ''
  bindsym $mod+l focus right
  ''}
  bindsym $mod+Shift+h move left
  bindsym $mod+Shift+j move down
  bindsym $mod+Shift+k move up
  bindsym $mod+Shift+l move right
  # small floating window, usefull for youtube or terminal indicator on top
  bindsym $mod+Shift+f fullscreen disable; floating enable; resize set 400 300; sticky enable; move window to position 2140 20
  bindsym $mod+Shift+space floating toggle
  bindsym $mod+f fullscreen toggle
  bindsym $mod+space focus mode_toggle

  bindsym $mod+Shift+r mode "  "
  mode "  " {
    bindsym h resize shrink width 10 px or 10 ppt
    bindsym j resize grow height 10 px or 10 ppt
    bindsym k resize shrink height 10 px or 10 ppt
    bindsym l resize grow width 10 px or 10 ppt
    bindsym Escape mode "default"
  }

  bindsym $mod+Escape mode "$mode_system"
  set $mode_system System:  (l)ock   log(o)ut   (s)uspend   (r)eboot   (p)oweroff
  mode "$mode_system" {
      bindsym l exec loginctl lock-session, mode "default"
      bindsym o exec i3-msg exit, mode "default"
      bindsym s exec systemctl suspend, mode "default"
      bindsym r exec systemctl reboot, mode "default"
      bindsym p exec systemctl poweroff, mode "default"

      bindsym Return mode "default"
      bindsym Escape mode "default"
  }

  # Restart-Related Bindings
  bindsym $mod+Shift+c reload
  bindsym $mod+Shift+x restart

  # Program-Related Bindings
  bindsym $mod+Return exec $term
  bindsym $mod+Shift+Return exec i3-msg split toggle && $term & && i3-msg split toggle
  bindsym $mod+d exec "rofi -show drun -modi drun,run -show-icons"
  bindsym $mod+p exec dejli-screenshot
  bindsym $mod+Shift+p exec dejli-gif
  bindsym $mod+Shift+e exec "i3-nagbar -t warning -m 'You pressed the exit shortcut. Do you really want to exit i3? This will end your X session.' -b 'Yes, exit i3' 'i3-msg exit'"

  # Volume & Media Bindings
  bindsym XF86AudioLowerVolume exec --no-startup-id wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%-
  bindsym XF86AudioRaiseVolume exec --no-startup-id wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%+
  bindsym XF86AudioMute exec --no-startup-id wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle
  bindsym XF86AudioMicMute exec --no-startup-id wpctl set-mute @DEFAULT_AUDIO_SOURCE@ toggle
  bindsym XF86AudioPlay exec playerctl play-pause
  bindsym XF86AudioPause exec playerctl pause
  bindsym XF86AudioNext exec playerctl next
  bindsym XF86AudioPrev exec playerctl previous
  bindsym XF86MonBrightnessDown exec --no-startup-id brightnessctl set 5%-
  bindsym XF86MonBrightnessUp exec --no-startup-id brightnessctl set 5%+
  bindsym XF86KbdBrightnessDown exec --no-startup-id brightnessctl --device=kbd_backlight set 10%-
  bindsym XF86KbdBrightnessUp exec --no-startup-id brightnessctl --device=kbd_backlight set 10%+
  bindsym XF86Search exec --no-startup-id rofi -show drun -modi drun,run -show-icons
  bindsym XF86LaunchA exec --no-startup-id rofi -show window
  bindsym XF86Sleep exec --no-startup-id systemctl suspend

  # Workspace-Related Bindings
  bindsym $mod+1 workspace $workspace1
  bindsym $mod+2 workspace $workspace2
  bindsym $mod+3 workspace $workspace3
  bindsym $mod+4 workspace $workspace4
  bindsym $mod+5 workspace $workspace5
  bindsym $mod+6 workspace $workspace6
  bindsym $mod+7 workspace $workspace7
  bindsym $mod+8 workspace $workspace8
  bindsym $mod+9 workspace $workspace9
  bindsym $mod+0 workspace $workspace10

  bindsym $mod+Shift+1 move container to workspace $workspace1; workspace $workspace1
  bindsym $mod+Shift+2 move container to workspace $workspace2; workspace $workspace2
  bindsym $mod+Shift+3 move container to workspace $workspace3; workspace $workspace3
  bindsym $mod+Shift+4 move container to workspace $workspace4; workspace $workspace4
  bindsym $mod+Shift+5 move container to workspace $workspace5; workspace $workspace5
  bindsym $mod+Shift+6 move container to workspace $workspace6; workspace $workspace6
  bindsym $mod+Shift+7 move container to workspace $workspace7; workspace $workspace7
  bindsym $mod+Shift+8 move container to workspace $workspace8; workspace $workspace8
  bindsym $mod+Shift+9 move container to workspace $workspace9; workspace $workspace9
  bindsym $mod+Shift+0 move container to workspace $workspace10; workspace $workspace10

  # Workspace Monitors
  workspace $workspace1 output $monitor1
  workspace $workspace2 output $monitor1
  workspace $workspace3 output $monitor1
  workspace $workspace4 output $monitor1
  workspace $workspace5 output $monitor1
  workspace $workspace6 output $monitor1
  workspace $workspace7 output $monitor1
  workspace $workspace8 output $monitor1
  workspace $workspace9 output $monitor1
  workspace $workspace10 output $monitor1
  workspace $workspace11 output $monitor2

  # Program Workspaces
  assign [class="Pronterface.py"] $workspace5
  assign [class="Cura"] $workspace5
  assign [class=".slic3r.pl-wrapped"] $workspace5
  assign [class="Slack"] $workspace10
  assign [class="discord"] $workspace7
  assign [class="Mail"] $workspace9
  assign [class="Daily"] $workspace9
  assign [class="pyfa.py"] $workspace6
  assign [class="eve-online.exe"] $workspace4
  for_window [class="^steam_app_horizonxi$"] move container to workspace $workspace5
  for_window [class="^steam_app_horizonxi$" title="^HorizonXI Launcher$"] move container to workspace $workspace4
  for_window [class="^steam_app_horizonxi$" title="^.*HorizonXI.*Ashita-cli[.]exe$"] move container to workspace $workspace4
  assign [class="^tera europe classic[+] launcher[.]exe$"] $workspace4
  assign [class="^tera[.]exe$"] $workspace5
  assign [class="exefile.exe"] $workspace5
  assign [title="Google Meet"] $workspace11
  assign [title="Google Calendar"] $workspace9
  assign [title="Gmail"] $workspace9
  assign [title="Steam"] $workspace4
  assign [class="Albion-Online"] $workspace5
  assign [class="Qemu-kvm"] $workspace3
  assign [class="l2.exe"] $workspace4
  assign [class="entropia.exe"] $workspace6
  assign [class="jetbrains-studio"] $workspace4
  assign [class="steam_app_1426050"] $workspace5
  assign [class="steam_app_1170950"] $workspace5
  assign [class="steam_app_1371580"] $workspace5
  assign [class="steam_app_1284210"] $workspace5
  assign [class="steam_app_2429640"] $workspace5
  assign [class="steam_app_1172710"] $workspace5
  assign [class="steam_app_8500"] $workspace5
  assign [class="steam_app_0"] $workspace5
  assign [class="steam_app_2344320"] $workspace5
  assign [class="clientloader.exe"] $workspace6
  assign [class="rn_fusebox.html"] $workspace3
  assign [class="dev-nohus-rift-MainKt"] $workspace7
  assign [class="steam_app_1063730"] $workspace5
  assign [class="steam_app_1808500"] $workspace5
  assign [class="steam_app_306130"] $workspace5
  assign [class="explorer.exe"] $workspace5
  assign [title="^Mortal Online 2  $"] $workspace5

  # fix graphics glitch
  new_window none

  # Floating
  for_window [window_role="pop-up"] floating enable
  for_window [window_role="bubble"] floating enable
  for_window [window_role="task_dialog"] floating enable
  for_window [window_role="Preferences"] floating enable
  for_window [class="Albion-Online"] border normal 0
  for_window [class="Albion-Online"] border pixel 0
  for_window [class="^steam_app_3125386889$" title="^Battle[.]net$"] fullscreen disable, floating enable, sticky disable, border none, resize set 100 ppt 99 ppt, move position center
  for_window [title="^C:.*cmd[.]exe$"] move scratchpad
  for_window [class="^steam_app_(3125386889|wowforever)$" title="^World of Warcraft$"] move container to workspace $workspace5, workspace $workspace5

  for_window [class="Dejli-desktop"] floating enable
  for_window [class="Dejli-desktop"] resize set 1024 768
  for_window [class="Dejli-desktop"] move position center
  for_window [class="^MO2 Radar$"] move container to workspace $workspace5
  for_window [class="^MO2 Radar$"] floating enable
  for_window [class="^MO2 Radar$"] resize set 576 616
  for_window [class="^MO2 Radar$"] move position 3244 1524
  for_window [class="^Aion Radar$"] move container to workspace $workspace5
  for_window [class="^Aion Radar$"] floating enable
  for_window [class="^Aion Radar$"] resize set 576 616
  for_window [class="^Aion Radar$"] move position 244 524
  for_window [title="^Mortal Online 2  $"] fullscreen disable
  for_window [title="^Mortal Online 2  $"] floating disable
  for_window [title="^Mortal Online 2  $"] border pixel 0

  for_window [class="Lxappearance"] floating enable
  for_window [class="Seahorse"] floating enable
  for_window [class="Pavucontrol"] floating enable
  for_window [class="Qalculate-gtk"] floating enable
  for_window [class=".kazam-wrapped"] floating enable
  for_window [class="Pidgin"] floating enable
  for_window [class="Pidgin"] resize set 400 600
  for_window [class="Pidgin"] move window to position 1500 50
  for_window [class="Thunar"] floating enable
  for_window [class="Thunar"] resize set 650 400
  for_window [class="Thunar"] move window to position 600 200
  for_window [class="Pcmanfm"] floating enable
  for_window [class="Pcmanfm"] resize set 1200 700
  for_window [class="Pcmanfm"] move window to position 100 300
  for_window [class="Thunderbird"] floating enable
  for_window [class="Thunderbird"] resize set 920 1060
  for_window [class="Thunderbird"] move window to position 1000 20
  for_window [class="Corebird"] floating enable
  for_window [class="Corebird"] resize set 450 1060
  for_window [class="Corebird"] move window to position 1470 18

  for_window [title="EVE Launcher"] floating enable
  for_window [title="EVE - D' Zwer"] floating enable
  for_window [title="EVE - D' Zwer"] resize set 1490 1420
  for_window [title="EVE - D' Zwer"] move window to position 0 20
  for_window [title="EVE - R' Zwer"] floating enable
  for_window [title="EVE - R' Zwer"] resize set 1490 1420
  for_window [title="EVE - R' Zwer"] move window to position 0 20
  for_window [title="EVE - P' Zwer"] floating enable
  for_window [title="EVE - P' Zwer"] resize set 1490 1420
  for_window [title="EVE - P' Zwer"] move window to position 0 20
  for_window [title="EVE - hollyoake09"] floating enable
  for_window [title="EVE - hollyoake09"] resize set 1490 1420
  for_window [title="EVE - hollyoake09"] move window to position 975 20
  for_window [title="EVE - R' hollyoake"] floating enable
  for_window [title="EVE - R' hollyoake"] resize set 1490 1420
  for_window [title="EVE - R' hollyoake"] move window to position 975 20
  for_window [title="EVE - P' hollyoake"] floating enable
  for_window [title="EVE - P' hollyoake"] resize set 1490 1420
  for_window [title="EVE - P' hollyoake"] move window to position 975 20
  for_window [title="EVE - Haibu"] floating enable
  for_window [title="EVE - Haibu"] resize set 1490 1420
  for_window [title="EVE - Haibu"] move window to position 1950 20
  for_window [title="EVE - R' Haibu"] floating enable
  for_window [title="EVE - R' Haibu"] resize set 1490 1420
  for_window [title="EVE - R' Haibu"] move window to position 1950 20
  for_window [title="EVE - P' Haibu"] floating enable
  for_window [title="EVE - P' Haibu"] resize set 1490 1420
  for_window [title="EVE - P' Haibu"] move window to position 1950 20
  for_window [title="EVE - Brqa"] floating enable
  for_window [title="EVE - Brqa"] resize set 1490 1420
  for_window [title="EVE - Brqa"] move window to position 1950 20
  for_window [title="EVE - D' Vorah"] floating enable
  for_window [title="EVE - D' Vorah"] resize set 1490 1420
  for_window [title="EVE - D' Vorah"] move window to position 0 20
  for_window [title="EVE - R' Vorah"] floating enable
  for_window [title="EVE - R' Vorah"] resize set 1490 1420
  for_window [title="EVE - R' Vorah"] move window to position 0 20
  for_window [title="EVE - P' Vorah"] floating enable
  for_window [title="EVE - P' Vorah"] resize set 1490 1420
  for_window [title="EVE - P' Vorah"] move window to position 0 20
  for_window [title="EVE - Hachi Onna"] floating enable
  for_window [title="EVE - Hachi Onna"] resize set 1490 1420
  for_window [title="EVE - Hachi Onna"] move window to position 975 20
  for_window [title="EVE - R' Hachi Onna"] floating enable
  for_window [title="EVE - R' Hachi Onna"] resize set 1490 1420
  for_window [title="EVE - R' Hachi Onna"] move window to position 975 20
  for_window [title="EVE - P' Hachi Onna"] floating enable
  for_window [title="EVE - P' Hachi Onna"] resize set 1490 1420
  for_window [title="EVE - P' Hachi Onna"] move window to position 975 20
  for_window [title="EVE - GeLaTe"] floating enable
  for_window [title="EVE - GeLaTe"] resize set 1490 1420
  for_window [title="EVE - GeLaTe"] move window to position 1950 20
  for_window [title="EVE - R' GeLaTe"] floating enable
  for_window [title="EVE - R' GeLaTe"] resize set 1490 1420
  for_window [title="EVE - R' GeLaTe"] move window to position 1950 20
  for_window [title="EVE - P' GeLaTe"] floating enable
  for_window [title="EVE - P' GeLaTe"] resize set 1490 1420
  for_window [title="EVE - P' GeLaTe"] move window to position 1950 20
  for_window [class="steam_app_8500"] floating enable
  for_window [class="steam_app_8500"] resize set 1490 1420
  for_window [class="steam_app_8500"] move window to position 0 20
  for_window [class="Albion-Online"] floating enable
  for_window [class="Albion-Online"] resize set 3440 1440
  for_window [class="Albion-Online"] move window to position 0 -20
  for_window [class="steam_app_327070"] fullscreen disable
  for_window [class="steam_app_327070"] floating enable
  for_window [class="steam_app_327070"] resize set 3440 1400
  for_window [class="steam_app_327070"] move window to position 0 20
  for_window [class="Embers Adrift"] floating enable
  for_window [class="Embers Adrift"] resize set 3440 1440
  for_window [class="Embers Adrift"] move window to position 0 -20
  for_window [class="l2.exe"] floating enable
  for_window [class="l2.exe"] resize set 1920 1440
  for_window [class="steam_app_1426050"] floating disable
  for_window [class="steam_app_1426050"] resize set 3440 1420
  for_window [class="steam_app_1426050"] move window to position 0 -20
  for_window [class="steam_app_1170950"] fullscreen disable
  for_window [class="steam_app_1170950"] floating disable
  for_window [class="steam_app_1170950"] border pixel 0
  for_window [class="entropia.exe"] floating enable
  for_window [class="entropia.exe"] resize set 1920 1420
  for_window [class="entropia.exe"] move window to position 760 20
  for_window [class="entropia.exe"] border normal 0
  for_window [class="entropia.exe"] border pixel 0
  for_window [class="clientloader.exe"] floating enable
  for_window [class="clientloader.exe"] move window to position 1300 400
  for_window [class="steam_app_1371580"] floating enable
  for_window [class="steam_app_1371580"] border normal 0
  for_window [class="steam_app_1371580"] border pixel 0
  for_window [class="steam_app_2429640"] floating enable
  for_window [class="steam_app_2429640"] border normal 0
  for_window [class="steam_app_2429640"] border pixel 0
  for_window [class="steam_app_2429640"] resize set 3440 1420
  for_window [class="steam_app_2429640"] move window to position 0 20
  for_window [class="steam_app_0"] floating enable
  for_window [class="steam_app_0"] border normal 0
  for_window [class="steam_app_0"] border pixel 0
  for_window [class="steam_app_0"] resize set 3440 1420
  for_window [class="steam_app_0"] move window to position 0 20
  for_window [class="steam_app_1284210"] floating enable
  for_window [class="steam_app_1284210"] border normal 0
  for_window [class="steam_app_1284210"] border pixel 0
  for_window [class="steam_app_1284210"] resize set 3440 1420
  for_window [class="steam_app_1284210"] move window to position 0 20
  for_window [title="React Native DevTools"] floating disable
  for_window [class="steam_app_1808500"] fullscreen disable
  for_window [class="explorer.exe"] fullscreen disable
  for_window [class="explorer.exe"] floating enable
  for_window [class="explorer.exe"] resize set 3440 1440
  for_window [class="explorer.exe"] move window to position 0 0
  for_window [class="explorer.exe"] floating disable
  for_window [class="^steam_app_horizonxi$"] fullscreen disable

  # Widow Colours
  #                         border  background text    indicator
  client.focused $base0D $base0D $base00 $base01
  client.focused_inactive $base02 $base02 $base03 $base01
  client.unfocused $base01 $base01 $base03 $base01
  client.urgent $base02 $base08 $base07 $base08

  # Bar
  bar {
    font pango: PragmataPro, FiraCode Nerd Font, Font Awesome 7 Free Solid, Noto Color Emoji 9
    status_command i3blocks
    position top
    padding 0 16
    strip_workspace_numbers no
    bindsym button4 nop
    bindsym button5 nop

    colors {
      separator $base03
      background $base01
      statusline $base05
      #                  border  background text
      focused_workspace  $base0C $base0D    $base00
      active_workspace   $base02 $base02    $base07
      inactive_workspace $base01 $base01    $base03
      urgent_workspace   $base08 $base08    $base07
    }
  }

  # toggle split orientation
  bindsym $mod+s split toggle

  # applications
  bindsym $mod+w exec --no-startup-id ${
    if useDejliBrowser then "dejli-browser --new-window" else "chrome-personal --new-window"
  }
  bindsym $mod+e exec --no-startup-id ${
    if useDejliBrowser then "dejli-browser-work --new-window" else "chrome-work --new-window"
  }
  bindsym $mod+r exec ${kitty}/bin/kitty -e zsh -ic yazi
  bindsym $mod+m exec $term -e btop

  # Windows switching

  bindsym $mod+a workspace back_and_forth
  bindsym Mod1+Tab focus right

  focus_follows_mouse yes
  mouse_warping output
  focus_wrapping no
  focus_on_window_activation focus
''
