{
  lib,
  modulesPath,
  ...
}:

{
  imports = [ (modulesPath + "/installer/scan/not-detected.nix") ];

  # Aurora installed-machine layout. The `imageLayout` UUIDs are the ones the
  # installer provisioned; the first-boot/initrd module uses them to publish
  # /dev/disk/aurora/{root,boot,efi} and to unlock the LUKS root.
  system.stateVersion = lib.mkForce "26.05";

  aurora.imageLayout = lib.mkForce {
    rootUUID = "4579e456-4226-451f-860e-5e303407688f";
    bootUUID = "35cced68-518c-4a90-9932-9a9523ec0f54";
    efiUUID = "E2A9-3D54";
    perInstallDevices = true;
  };

  boot = {
    # Top row sends F1-F12 normally; Fn+F10/F11/F12 are mute/volume down/volume up.
    kernelParams = [
      "console=tty0"
      "hid_apple.fnmode=2"
    ];

    tmp.cleanOnBoot = true;
  };

  swapDevices = [ ];

  networking = {
    dhcpcd.enable = false;
    hostId = "8425e349";
    useNetworkd = false;
    networkmanager.enable = true;
    networkmanager.plugins = lib.mkForce [ ];
    networkmanager.dns = "systemd-resolved";
    # Use systemd-resolved instead of resolvconf (configured in services.nix)
    # Custom nameservers are set via services.resolved.fallbackDns
    resolvconf.enable = false;
  };

  # Keep local builds bounded so parallel C++ jobs do not exhaust memory.
  nix.settings.max-jobs = lib.mkDefault 2;
  nix.settings.cores = lib.mkDefault 4;
}
