{ colors }:
''
  #!/usr/bin/env bash

  for supply in /sys/class/power_supply/*; do
    [ -r "$supply/type" ] || continue
    [ "$(cat "$supply/type" 2>/dev/null)" = "Battery" ] || continue
    capacity=$(cat "$supply/capacity" 2>/dev/null) || continue
    status=$(cat "$supply/status" 2>/dev/null)
    break
  done

  if [ -z "''${capacity:-}" ]; then
    exit 0
  fi

  if [ "$capacity" -ge 90 ]; then
    icon=""
  elif [ "$capacity" -ge 65 ]; then
    icon=""
  elif [ "$capacity" -ge 40 ]; then
    icon=""
  elif [ "$capacity" -ge 15 ]; then
    icon=""
  else
    icon=""
  fi

  color="${colors.foreground}"
  if [ "$status" = "Charging" ]; then
    color="${colors.green}"
  elif [ "$status" = "Discharging" ] && [ "$capacity" -le 10 ]; then
    color="${colors.red}"
  fi

  printf ' %s %s%%\n' "$icon" "$capacity"
  printf ' %s%%\n' "$capacity"
  printf '%s\n' "$color"
''
