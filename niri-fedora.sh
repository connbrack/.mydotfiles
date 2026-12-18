#!/usr/bin/env bash
# Fedora Minimal -> niri + DankMaterialShell desktop
# Run as your normal user (NOT with sudo). It calls sudo itself.
set -euo pipefail
 
if [[ $EUID -eq 0 ]]; then
  echo "Run this as your normal user; it uses sudo where needed." >&2
  exit 1
fi
sudo -v
# keep sudo alive for the duration of the script
while true; do sudo -n true; sleep 50; kill -0 "$$" || exit; done 2>/dev/null &
 
DNF=(sudo dnf install -y --skip-unavailable)   # tolerate package renames across releases
gpu() { lspci -nn | grep -E 'VGA|3D|Display' | grep -qi "$1"; }
 
# ---------------------------------------------------------------- base tools
"${DNF[@]}" dnf5-plugins pciutils usbutils
 
# ---------------------------------------------------------------- firmware
# Install broadly instead of detecting: it's a few hundred MB and covers
# almost any laptop/desktop (wifi, BT, audio DSPs, GPUs, CPU microcode).
"${DNF[@]}" \
  linux-firmware \
  iwlwifi-mvm-firmware iwlwifi-dvm-firmware atheros-firmware brcmfmac-firmware \
  mt7xxx-firmware realtek-firmware \
  alsa-sof-firmware intel-audio-firmware cirrus-audio-firmware alsa-ucm \
  intel-gpu-firmware amd-gpu-firmware nvidia-gpu-firmware \
  amd-ucode-firmware microcode_ctl \
  fwupd
 
# ---------------------------------------------------------------- RPM Fusion
FEDORA=$(rpm -E %fedora)
"${DNF[@]}" \
  "https://mirrors.rpmfusion.org/free/fedora/rpmfusion-free-release-${FEDORA}.noarch.rpm" \
  "https://mirrors.rpmfusion.org/nonfree/fedora/rpmfusion-nonfree-release-${FEDORA}.noarch.rpm"
 
# ---------------------------------------------------------------- GPU / video accel
"${DNF[@]}" mesa-dri-drivers mesa-vulkan-drivers
if gpu intel; then
  "${DNF[@]}" intel-media-driver
fi
if gpu 'amd|ati'; then
  sudo dnf swap -y mesa-va-drivers mesa-va-drivers-freeworld || true
fi
if gpu nvidia; then
  "${DNF[@]}" akmod-nvidia xorg-x11-drv-nvidia-cuda
  echo ">>> NVIDIA: if Secure Boot is on, you must enroll the akmods MOK key (see RPM Fusion docs)."
fi
 
# ---------------------------------------------------------------- desktop
sudo dnf copr enable -y duxlabs/dms
 
"${DNF[@]}" \
  niri dms dms-greeter greetd \
  xwayland-satellite \
  xdg-desktop-portal-gnome xdg-desktop-portal-gtk \
  nautilus gvfs gvfs-mtp gvfs-smb file-roller \
  gnome-keyring gnome-keyring-pam seahorse \
  gnome-text-editor loupe papers \
  bluez \
  pipewire pipewire-pulseaudio pipewire-alsa wireplumber pavucontrol \
  NetworkManager-wifi \
  tuned-ppd upower brightnessctl accountsservice \
  xdg-user-dirs kitty wl-clipboard \
  google-noto-sans-fonts google-noto-emoji-fonts
 
# ---------------------------------------------------------------- Nerd Font (FiraCode Nerd Font Mono)
# Not packaged in Fedora repos; install from upstream release into ~/.local/share/fonts
"${DNF[@]}" curl tar xz fontconfig
NF_DIR="$HOME/.local/share/fonts/FiraCodeNerdFont"
if ! fc-list | grep -qi 'FiraCode Nerd Font Mono'; then
  mkdir -p "$NF_DIR"
  curl -fsSL https://github.com/ryanoasis/nerd-fonts/releases/latest/download/FiraCode.tar.xz \
    | tar -xJ -C "$NF_DIR" --wildcards '*NerdFontMono-*.ttf'
  fc-cache -f "$NF_DIR"
fi

# ---------------------------------------------------------------- apps
"${DNF[@]}" \
  firefox \
  libreoffice libreoffice-gtk3 \
  showtime decibels \
  gnome-calculator gnome-disk-utility baobab \
  snapshot gnome-font-viewer

# gjs: runtime for decibels (music player); not pulled in as a dependency
"${DNF[@]}" gjs
 
# ---------------------------------------------------------------- codecs (RPM Fusion)
sudo dnf swap -y ffmpeg-free ffmpeg --allowerasing || true
sudo dnf group install -y multimedia || true
 
# ---------------------------------------------------------------- services
sudo systemctl enable greetd bluetooth
sudo systemctl set-default graphical.target
 
# user-level
systemctl --user add-wants niri.service dms
xdg-user-dirs-update
 
# dark mode for GTK3/GTK4 apps (incl. the keyring prompt)
"${DNF[@]}" adw-gtk3-theme
gsettings set org.gnome.desktop.interface gtk-theme adw-gtk3-dark
gsettings set org.gnome.desktop.interface color-scheme prefer-dark

# Catppuccin Macchiato for Qt/KDE apps (e.g. KDE Connect)
# Requires QT_QPA_PLATFORMTHEME "kde" in the niri config environment block.
"${DNF[@]}" plasma-integration plasma-workspace kdeconnectd
CTP_TMP=$(mktemp -d)
curl -fsSL https://github.com/catppuccin/kde/archive/refs/heads/main.tar.gz \
  | tar -xz -C "$CTP_TMP" --strip-components=1
mkdir -p "$HOME/.local/share/color-schemes"
cp "$CTP_TMP"/generated/color-schemes/CatppuccinMacchiato*.colors "$HOME/.local/share/color-schemes/"
rm -rf "$CTP_TMP"
plasma-apply-colorscheme CatppuccinMacchiatoMauve || true
 
echo "Done. Configure greetd/niri, then reboot."
 
