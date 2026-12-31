{ i3lock-color, procps, xset, lockWallpaper }:
''
  # Command to start the locker (should not fork)
  locker="${i3lock-color}/bin/i3lock --nofork --image=${lockWallpaper} --fill"

  # Delay in seconds. Note that by default systemd-logind allows a maximum sleep
  # delay of 5 seconds.
  sleep_delay=1

  # Run before starting the locker
  pre_lock() {
      ${procps}/bin/pkill -SIGUSR1 dunst || true # pause dunst
      return
  }

  # Run after the locker exits
  post_lock() {
      # Wake the display explicitly and clear any screensaver blanking on unlock
      ${xset}/bin/xset dpms force on || true
      ${xset}/bin/xset s reset || true
      ${procps}/bin/pkill -SIGUSR2 dunst || true # resume
      return
  }

  pre_lock

  # kill locker if we get killed
  trap 'kill %%' TERM INT
  trap post_lock EXIT

  if [[ -e /dev/fd/''${XSS_SLEEP_LOCK_FD:--1} ]]; then
      # lock fd is open, make sure the locker does not inherit a copy
      $locker {XSS_SLEEP_LOCK_FD}<&- &

      sleep $sleep_delay

      # now close our fd (only remaining copy) to indicate we're ready to sleep
      exec {XSS_SLEEP_LOCK_FD}<&-
  else
      $locker &
  fi

  wait # for locker to exit
''
