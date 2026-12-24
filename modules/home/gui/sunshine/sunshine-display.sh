#!/bin/sh
set -eu

export PATH="/run/current-system/sw/bin:/run/wrappers/bin:${PATH:-}"
export DISPLAY="${DISPLAY:-:0}"
state_dir="${XDG_RUNTIME_DIR:-/tmp}/sunshine-display"
state_file="$state_dir/display"
kind_file="$state_dir/kind"
janitor_log="$HOME/.cache/sunshine-display-janitor.log"
mkdir -p "$state_dir"

display_output() {
  xrandr --query | awk '/ connected/ {print $1; exit}'
}

current_mode() {
  xrandr --query | awk -v o="$1" '$1 == o && $2 == "connected" {print $3}' | cut -d+ -f1
}

current_rate() {
  xrandr --query | awk -v o="$1" '
    $1 == o { found = 1 }
    found && /\*/ {
      for (i = 1; i <= NF; i++) if ($i ~ /\*/) {
        gsub(/[*+]/, "", $i)
        print $i
        exit
      }
    }'
}

save_state() {
  [ -f "$state_file" ] && return 0
  out=$(display_output)
  printf '%s %s %s\n' "$out" "$(current_mode "$out")" "$(current_rate "$out")" > "$state_file"
}

apply_mode() {
  out=$1 w=$2 h=$3 r=$4
  name="${w}x${h}"
  if xrandr --query | grep -qE "^[[:space:]]+${name}[[:space:]]"; then
    xrandr --output "$out" --mode "$name" --rate "$r"
    return 0
  fi
  modeline=$("$CVT" "$w" "$h" "$r" | sed -n 's/^Modeline //p')
  [ -n "$modeline" ] || return 1
  modename=$(printf '%s\n' "$modeline" | awk '{gsub(/"/, "", $1); print $1}')
  modevals=$(printf '%s\n' "$modeline" | cut -d' ' -f2-)
  xrandr --newmode "$modename" $modevals >/dev/null 2>&1 || true
  xrandr --addmode "$out" "$modename"
  xrandr --output "$out" --mode "$modename"
}

apply_client_resolution() {
  width="${SUNSHINE_CLIENT_WIDTH:-1920}"
  height="${SUNSHINE_CLIENT_HEIGHT:-1080}"
  fps="${SUNSHINE_CLIENT_FPS:-60}"
  out=$(display_output)
  if ! apply_mode "$out" "$width" "$height" "$fps"; then
    apply_mode "$out" 1920 1080 60 || true
  fi
}

restore_state() {
  if [ -f "$state_file" ]; then
    read -r out mode rate < "$state_file" || true
    if [ -n "${out:-}" ] && [ "$mode" != "0x0" ]; then
      xrandr --output "$out" --mode "$mode" --rate "$rate" >/dev/null 2>&1 || true
    fi
    rm -f "$state_file" "$kind_file" "$state_dir/launcher.pid" "$state_dir/workspace"
  fi
}

save_kind() {
  printf '%s\n' "$1" > "$kind_file"
}

wow_running() {
  pgrep -f '^C:.*Wow\.exe' >/dev/null 2>&1
}

case "${1:-}" in
  apply)
    save_state
    save_kind app
    apply_client_resolution
    ;;
  undo)
    restore_state
    ;;
  wow-apply)
    save_state
    save_kind wow
    apply_client_resolution
    i3-msg 'bar mode invisible' >/dev/null 2>&1 || true
    if ! wow_running; then
      prev_ws=$(i3-msg -t get_workspaces 2>/dev/null | jq -r '.[] | select(.focused) | .name' 2>/dev/null || true)
      if [ -n "${prev_ws:-}" ] && [ "$prev_ws" != "Stream" ]; then
        printf '%s\n' "$prev_ws" > "$state_dir/workspace"
      fi
      i3-msg 'workspace "Stream"' >/dev/null 2>&1 || true
      i3-msg '[title="^Battle.net$"] move container to workspace "Stream", focus' >/dev/null 2>&1 || true
    else
      i3-msg '[title="^World of Warcraft$"] fullscreen enable' >/dev/null 2>&1 || true
      i3-msg '[title="^World of Warcraft$"] focus' >/dev/null 2>&1 || true
    fi
    ;;
  wow-undo)
    i3-msg '[title="^World of Warcraft$"] fullscreen disable' >/dev/null 2>&1 || true
    i3-msg 'bar mode dock' >/dev/null 2>&1 || true
    focused=$(i3-msg -t get_workspaces 2>/dev/null | jq -r '.[] | select(.focused) | .name' 2>/dev/null || true)
    saved_ws=$(cat "$state_dir/workspace" 2>/dev/null || true)
    if [ "$focused" = "Stream" ]; then
      if [ -n "${saved_ws:-}" ] && [ "$saved_ws" != "Stream" ]; then
        i3-msg "workspace \"$saved_ws\"" >/dev/null 2>&1 || true
      else
        i3-msg 'workspace back_and_forth' >/dev/null 2>&1 || true
      fi
    fi
    rm -f "$state_dir/workspace"
    restore_state
    ;;
  launch)
    mkdir -p "${janitor_log%/*}"
    launch_log="$HOME/.cache/wow-forever-launch.log"
    if wow_running; then
      exit 0
    fi
    export WINEPREFIX="$HOME/.local/share/Steam/steamapps/compatdata/3125386889/pfx"
    export PROTONPATH="$HOME/.local/share/Steam/compatibilitytools.d/GE-Proton10-34"
    export GAMEID=umu-wowforever
    export WINEDEBUG=-all
    echo "$(date): starting WoW Forever via umu-run" >> "$launch_log"
    setsid umu-run "C:\\launch-wowf.bat" >> "$launch_log" 2>&1 &
    echo $! > "$state_dir/launcher.pid"
    ;;
  local-launch)
    i3-msg 'workspace number 5' >/dev/null 2>&1 || true
    if wow_running; then
      i3-msg '[title="^World of Warcraft$"] focus' >/dev/null 2>&1 || true
      exit 0
    fi
    exec "$0" launch
    ;;
  janitor)
    mkdir -p "${janitor_log%/*}"
    was_wow=0
    while :; do
      if [ -f "$state_file" ]; then
        kind=$(cat "$kind_file" 2>/dev/null || printf 'app')
        connected=0
        last_event=$(grep -E "CLIENT (CONNECTED|DISCONNECTED)" "$HOME/.config/sunshine/sunshine.log" 2>/dev/null | tail -1 || true)
        case "$last_event" in
          *"CLIENT CONNECTED"*) connected=1 ;;
        esac
        if [ "$kind" = "wow" ]; then
          if wow_running; then
            was_wow=1
          elif [ -f "$state_dir/launcher.pid" ]; then
            if ! kill -0 "$(cat "$state_dir/launcher.pid" 2>/dev/null)" 2>/dev/null; then
              echo "$(date): game launcher exited; restoring desktop state" >> "$janitor_log"
              "$0" wow-undo >/dev/null 2>&1 || true
              was_wow=0
            fi
          elif [ "$was_wow" = 1 ]; then
            echo "$(date): WoW exited; restoring desktop state" >> "$janitor_log"
            "$0" wow-undo >/dev/null 2>&1 || true
            was_wow=0
          else
            age=$(( $(date +%s) - $(stat -c %Y "$state_file" 2>/dev/null || echo 0) ))
            if [ "$age" -gt 120 ]; then
              echo "$(date): stale WoW session; restoring desktop state" >> "$janitor_log"
              "$0" wow-undo >/dev/null 2>&1 || true
              was_wow=0
            fi
          fi
        else
          if [ "$connected" = 0 ]; then
            echo "$(date): client disconnected; restoring desktop state" >> "$janitor_log"
            "$0" undo >/dev/null 2>&1 || true
          fi
        fi
      else
        was_wow=0
      fi
      sleep 3
    done
    ;;
  *)
    echo "usage: $0 apply|undo|wow-apply|wow-undo|launch|local-launch|janitor" >&2
    exit 2
    ;;
esac
