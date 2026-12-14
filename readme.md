# Dotfiles

Nix configurations for NixOS and nix-darwin hosts.

Read [CI bootstrap: Attic and GitHub runners](docs/nix-ci.md) for the CI setup.

## Secrets

Agenix manages the secrets.

### Create an SSH key

```bash
ssh-keygen -t ed25519 -C dejan@ranisavljevic.com
```

### Create the agenix identity key

Agenix reads its identity key from `~/.ssh/agenix`. Copy the SSH key to that path:

```bash
mkdir -p ~/.ssh
cp ~/.ssh/id_ed25519 ~/.ssh/agenix
```

### Show the age public key

```bash
nix-shell -p ssh-to-age --run "ssh-to-age -i ~/.ssh/id_ed25519.pub"
```

### Create or edit a secret

```bash
cd secrets
agenix -i ~/.ssh/agenix -e secret_name.age
```

### Add a host key

When you add a host key to `secrets/secrets.nix`, encrypt all secrets again:

```bash
agenix -r
```

## Rebuild the system

To rebuild and switch to the new generation:

```bash
sudo nixos-rebuild switch --flake .#
```

## Test in a VM

Build and test the NixOS configuration in a virtual machine.

Build the VM:

```bash
nix build ./#nixosConfigurations.vm.config.system.build.vm
```

Start the VM:

```bash
./result/bin/run-nixos-vm
```

To connect over SSH, forward port 2222 on the host to port 22 in the VM:

```bash
QEMU_NET_OPTS="hostfwd=tcp::2222-:22" ./result/bin/run-nixos-vm
```

Then connect:

```bash
ssh -p 2222 nixos@localhost
```

## Rebuild on macOS

```bash
nix --extra-experimental-features "nix-command flakes" run nix-darwin -- switch --flake .#
```

## Rebuild a remote host

Use `--target-host` to rebuild a remote host:

```bash
nixos-rebuild switch --flake .#m910q1 --target-host 192.168.1.111
```
