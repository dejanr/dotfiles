{
  inputs,
  lib,
  modulesPath,
  pkgs,
  ...
}:

let
  hostName = "theory";
  system = pkgs.stdenv.hostPlatform.system;
  auroraFirstboot = inputs.aurora.packages.${system}.firstboot;
in
{
  imports = [
    (modulesPath + "/installer/scan/not-detected.nix")
  ];

  # Apple Silicon (M5 Pro, apple,j716s / t6050). Kernel, initrd module list,
  # Mesa, firmware handoff, speaker protection, input and platform tools all
  # come from aurora.nixosModules.hardware (imported in configuration.nix).
  boot = {
    # U-Boot on Asahi has no EFI variables. The installer put an Aurora GRUB
    # stub on the ESP that finds /boot by marker on the startup disk only, so
    # use GRUB on the removable path and keep that stub's layout.
    loader = {
      grub = {
        enable = true;
        efiSupport = true;
        efiInstallAsRemovable = true;
        device = "nodev";
        # Keep GRUB in text mode like the Aurora image, so it does not clear
        # the boot logo with a gfxterm mode switch.
        font = null;
        splashImage = null;
        # Keep the installer-provisioned generation as a fallback while the
        # decoupled host is still new.
        configurationLimit = 30;
        extraInstallCommands = ''
          boot_uuid=$(${pkgs.util-linux}/bin/findmnt -nro UUID --mountpoint /boot)
          efi_uuid=$(${pkgs.util-linux}/bin/findmnt -nro UUID --mountpoint /boot/efi)
          [[ -n $boot_uuid && -n $efi_uuid ]] || exit 1
          ${pkgs.python3.interpreter} ${auroraFirstboot}/lib/aurora/aurora-harden-grub / --flavor arch \
            --boot-uuid "$boot_uuid" --efi-uuid "$efi_uuid" \
            --grub-mkimage ${pkgs.grub2_efi}/bin/grub-mkimage --grub-modules ${pkgs.grub2_efi}/lib/grub/arm64-efi
          # UGA is x86-only; arm64 GRUB has no efi_uga module to load.
          ${pkgs.gnused}/bin/sed -i '/^[[:space:]]*insmod efi_uga[[:space:]]*$/d' /boot/grub/grub.cfg
        '';
      };
      efi = {
        efiSysMountPoint = "/boot/efi";
        canTouchEfiVariables = false;
      };
      timeout = 5;
    };

    # The installer-provisioned root is LUKS2 on nvme0n1p6. The decoupled
    # hardware module does not include Aurora's first-boot initrd, so unlock
    # it with the standard NixOS systemd initrd path.
    initrd.luks.devices.root = {
      device = "/dev/disk/by-uuid/67e26069-1042-4dc1-9b87-c1dd6a8a46fe";
      allowDiscards = true;
    };

    tmp.cleanOnBoot = true;
  };

  # LUKS (nvme0n1p6) + btrfs. The LUKS unlock is declared in boot.initrd
  # above; only the mounted subvolumes are declared here.
  fileSystems."/" = {
    device = "/dev/mapper/root";
    fsType = "btrfs";
    options = [
      "subvol=root"
      "compress=zstd"
    ];
  };

  fileSystems."/home" = {
    device = "/dev/mapper/root";
    fsType = "btrfs";
    options = [
      "subvol=home"
      "compress=zstd"
    ];
  };

  fileSystems."/boot" = {
    device = "/dev/disk/by-uuid/35cced68-518c-4a90-9932-9a9523ec0f54";
    fsType = "ext4";
  };

  fileSystems."/boot/efi" = {
    device = "/dev/disk/by-uuid/E2A9-3D54";
    fsType = "vfat";
    options = [
      "fmask=0022"
      "dmask=0022"
    ];
  };

  swapDevices = [ ];

  networking = {
    dhcpcd.enable = false;
    hostId = "8425e349";
    hostName = "${hostName}";
    useNetworkd = false;
    networkmanager.enable = true;
    networkmanager.plugins = lib.mkForce [ ];
    networkmanager.dns = "systemd-resolved";
    # Use systemd-resolved instead of resolvconf (configured in services.nix)
    # Custom nameservers are set via services.resolved.fallbackDns
    resolvconf.enable = false;
  };

  nixpkgs.hostPlatform = lib.mkDefault "aarch64-linux";
  nix.settings.max-jobs = lib.mkDefault 8;
}
