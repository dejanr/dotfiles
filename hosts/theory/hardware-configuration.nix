{
  lib,
  modulesPath,
  ...
}:

let
  hostName = "theory";
in
{
  imports = [
    (modulesPath + "/installer/scan/not-detected.nix")
  ];

  # Apple Silicon (M5 Pro, apple,j716s / t6050). Kernel, initrd module list,
  # Mesa, firmware handoff, speaker protection, input and platform tools all
  # come from aurora.nixosModules.hardware (imported in configuration.nix).
  boot = {
    # U-Boot on Asahi has no EFI variables, so boot entries go to the fallback
    # path instead. Stage 2 is refreshed by aurora.nixosModules.installed.
    loader = {
      systemd-boot.enable = true;
      systemd-boot.configurationLimit = 19;
    };

    tmp.cleanOnBoot = true;
  };

  # LUKS (nvme0n1p6) + btrfs. The device mapper unlock happens in the aurora
  # Stage 1 / initrd, so only the mounted subvolumes are declared here.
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
