# NixOS logo on the Aura ESP Stage 2 and the NixOS Plymouth splash.
{ config, inputs, lib, pkgs, ... }:
let
  system = pkgs.stdenv.hostPlatform.system;
  auroraPkgs = import inputs.aurora.inputs.nixpkgs {
    inherit system;
    overlays = [
      inputs.aurora.inputs.apple-silicon.overlays.default
      inputs.aurora.overlays.default
    ];
  };

  # Aura links its logo at 48/128/256 px into both stages. Stage 2 lives on
  # the ESP and can be updated here; the enrolled Stage 1 logo belongs to the
  # installer boot object.
  nixosLogo = "${pkgs.nixos-icons}/share/icons/hicolor/256x256/apps/nix-snowflake-white.png";
  aura = auroraPkgs.m1n1.override { customLogo = nixosLogo; };
  uboot = auroraPkgs.uboot-asahi.override { m1n1 = aura; };

  scripts = inputs.aurora.outPath + "/scripts";
  stage2Parser = pkgs.writeTextDir "stage2.py" (builtins.readFile (scripts + "/stage2.py"));
  kernel = config.boot.kernelPackages.kernel;
  dtbs = "${kernel}/dtbs/apple";
  dtbAbi = kernel.auroraDtbAbi or 0;

  combined = pkgs.runCommand "boot.bin" { nativeBuildInputs = [ pkgs.dtc pkgs.python3 ]; } ''
    export PYTHONPATH=${stage2Parser}
    cat ${aura}/lib/m1n1/m1n1.bin > $out
    tmp=$(mktemp)
    for dtb in ${dtbs}/t6*.dtb ${dtbs}/t81*.dtb; do
      cat "$dtb" > "$tmp"
      subnodes=$(fdtget -l "$dtb" /)
      if printf '%s\n' "$subnodes" | grep -qx '__symbols__'; then
        fdtput -r "$tmp" /__symbols__
      fi
      fdtput -c "$tmp" /__symbols__
      dtc -q -a 8 -I dtb -O dtb "$tmp" >> $out
    done
    rm -f -- "''${tmp:?}"
    cat ${uboot}/u-boot-nodtb.bin.gz >> $out
  '';

  stage2 = pkgs.runCommand "aurora-stage2" { nativeBuildInputs = [ pkgs.python3 ]; } ''
    export PYTHONPATH=${stage2Parser}
    mkdir $out
    cp ${combined} $out/boot.bin
    ln -s ${aura}/lib/m1n1/m1n1.bin $out/aura.bin
    echo ${toString dtbAbi} > $out/dtb-abi
    python3 ${scripts}/check-stage2.py --stage2 $out/boot.bin \
      --aura ${aura}/lib/m1n1/m1n1.bin \
      --require-board j700 --require-board j616s --require-board j614s > $out/manifest.json
    sha256sum $out/boot.bin | cut -d' ' -f1 > $out/boot.bin.sha256
    if [[ -e ${aura}/share/aura/monitor-free ]]; then
      touch $out/monitor-free
      ${pkgs.runtimeShell} ${scripts}/build-ctxr-stage2.sh \
        ${scripts}/check-stage2.py ${scripts}/prepare-stage2.py ${scripts}/prepare-ctxr-stage2.py \
        $out/boot.bin ${aura}/lib/m1n1/m1n1.bin $out/ctxr
    fi
  '';

  installStage2 = pkgs.writeShellApplication {
    name = "aurora-install-stage2";
    runtimeInputs = [
      pkgs.coreutils
      pkgs.util-linux
      auroraPkgs.aurora-stage2
    ];
    text = lib.removePrefix "#!/usr/bin/env bash\n" (
      builtins.readFile (scripts + "/install-stage2.sh")
    );
  };

  commitStage2 = pkgs.writeShellApplication {
    name = "aurora-stage2-commit";
    runtimeInputs = [
      pkgs.coreutils
      pkgs.util-linux
      auroraPkgs.aurora-stage2
    ];
    text = ''
      mode=''${1:-commit}
      esp=/boot/efi
      if ! mountpoint -q "$esp"; then
        echo "aurora-stage2-commit: $esp is not mounted" >&2
        exit 1
      fi
      ESP_ROOT=$esp
      ESP_DEVICE=$(findmnt -n -o SOURCE --mountpoint "$esp" | tail -n 1)
      ESP_FSTYPE=$(findmnt -n -o FSTYPE --mountpoint "$esp" | tail -n 1)
      TARGET=$esp/m1n1/boot.bin
      AURORA_MONITOR_FREE_MARKER=${aura}/share/aura/monitor-free
      AURORA_BOOTLOADER=grub
      AURORA_CONFIGURATION_LIMIT=${toString config.boot.loader.grub.configurationLimit}
      export ESP_ROOT ESP_DEVICE ESP_FSTYPE TARGET AURORA_MONITOR_FREE_MARKER AURORA_BOOTLOADER AURORA_CONFIGURATION_LIMIT
      exec aurora-stage2 "$mode"
    '';
  };

  udevadm = "${config.boot.initrd.systemd.package}/bin/udevadm";
  readlink = "${pkgs.coreutils}/bin/readlink";

  # Coldplug the Apple display ahead of the rest of the udev coldplug so
  # Plymouth can start on appledrm. Adapted from Aurora's boot-splash module.
  earlyKms = pkgs.writeShellScript "aurora-early-kms" ''
    set -u
    admacs=()
    devices=()
    for dev in /sys/bus/platform/devices/*; do
      [ -r "$dev/modalias" ] || continue
      read -r alias < "$dev/modalias" || continue
      case "$alias" in
        *Capple,*-display-admac|*Capple,*-display-admacC*|*Capple,*admac|*Capple,*admacC*)
          admacs+=("$(${readlink} -f "$dev")")
          continue
          ;;
        *Capple,*display-subsystem|*Capple,*display-subsystemC*|*Capple,*dcp|*Capple,*dcpC*|*Capple,*dcpext|*Capple,*dcpextC*|*Capple,*-dcp-iboot|*Capple,*-dcp-ibootC*) ;;
        *Capple,*atcphy*|*Capple,*-dp-phy|*Capple,*-dp-phyC*|*Capple,*-combo-phy|*Capple,*-combo-phyC*|*Capple,*-dptx-phy|*Capple,*-dptx-phyC*|*Capple,*-display-crossbar|*Capple,*-display-crossbarC*|*Capple,*-i2cC*|*Capple,i2c|*Capple,*spmi|*Capple,*spmiC*|*Capple,*-usb4-acio|*Capple,*-usb4-acioC*|*Capple,*-usb4-nhi|*Capple,*-usb4-nhiC*) ;;
        *) continue ;;
      esac
      devices+=("$(${readlink} -f "$dev")")
      for link in "$dev"/supplier:*; do
        [ -e "$link/supplier" ] && devices+=("$(${readlink} -f "$link/supplier")")
      done
    done
    [ ''${#admacs[@]} -gt 0 ] && ${udevadm} trigger --action=add "''${admacs[@]}"
    [ ''${#devices[@]} -gt 0 ] || exit 0
    ${udevadm} trigger --action=add "''${devices[@]}"
    ${udevadm} trigger --action=add --subsystem-match=spmi --subsystem-match=i2c --subsystem-match=typec --subsystem-match=thunderbolt
    ${udevadm} trigger --action=add --subsystem-match=drm
  '';

  kmsHandover = pkgs.writeShellScript "aurora-kms-handover" (
    builtins.readFile "${inputs.aurora.outPath}/modules/aurora-early-kms-wait.sh"
  );
in
{
  boot = {
    kernelParams = [ "plymouth.ignore-serial-consoles" ];

    plymouth = {
      enable = true;
      package = auroraPkgs.plymouth;
      theme = "spinner";
      logo = nixosLogo;
    };

    initrd.systemd = {
      services.aurora-early-kms = {
        description = "Coldplug the Apple display before the other devices";
        unitConfig.DefaultDependencies = false;
        wantedBy = [ "sysinit.target" ];
        after = [ "systemd-udevd.service" ];
        wants = [ "systemd-udevd.service" ];
        before = [ "systemd-udev-trigger.service" "plymouth-start.service" ];
        serviceConfig.Type = "oneshot";
        serviceConfig.ExecStart = earlyKms;
      };
      services.aurora-kms-handover = {
        description = "Hand the splash to the Apple display driver before the pivot";
        unitConfig.DefaultDependencies = false;
        wantedBy = [ "initrd.target" ];
        after = [ "initrd-root-fs.target" "systemd-udevd.service" "plymouth-start.service" "aurora-early-kms.service" ];
        before = [ "initrd-cleanup.service" "initrd-switch-root.target" ];
        serviceConfig.Type = "oneshot";
        serviceConfig.ExecStart = kmsHandover;
      };
      storePaths = [ earlyKms kmsHandover ];
    };

    loader.grub.extraInstallCommands = lib.mkAfter ''
      AURORA_BOOTLOADER=grub AURORA_CONFIGURATION_LIMIT=${toString config.boot.loader.grub.configurationLimit} \
        ${installStage2}/bin/aurora-install-stage2 ${stage2} /boot/efi "''${1:-}"
    '';
  };

  systemd.services.aurora-stage2-commit = {
    description = "Commit a successful Aurora Stage 2 trial";
    wantedBy = [ "multi-user.target" ];
    after = [ "local-fs.target" "multi-user.target" "aurora-sep-identity-mirror.service" ];
    before = [ "shutdown.target" ];
    conflicts = [ "shutdown.target" ];
    unitConfig = {
      DefaultDependencies = false;
      RequiresMountsFor = "/boot/efi";
      ConditionPathExists = "/boot/efi/aura-try";
    };
    restartIfChanged = false;
    serviceConfig = {
      Type = "oneshot";
      RemainAfterExit = true;
      ExecStart = "${commitStage2}/bin/aurora-stage2-commit commit";
    };
  };

  systemd.services.aurora-stage2-guard = {
    description = "Return an uncommitted Aurora trial to the configured Stage 2";
    unitConfig = {
      ConditionPathExists = "/proc/device-tree/chosen/aurora,trial";
      RequiresMountsFor = "/boot/efi";
    };
    serviceConfig = {
      Type = "oneshot";
      ExecStart = "${commitStage2}/bin/aurora-stage2-commit guard";
    };
  };

  systemd.timers.aurora-stage2-guard = {
    description = "Limit an uncommitted Aurora Stage 2 trial to twelve minutes";
    wantedBy = [ "timers.target" ];
    unitConfig.ConditionPathExists = "/proc/device-tree/chosen/aurora,trial";
    timerConfig = {
      OnBootSec = "12min";
      AccuracySec = "10s";
    };
  };
}
