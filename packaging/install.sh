#!/bin/sh
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
data_dir=${XDG_DATA_HOME:-$HOME/.local/share}
app_dir=$data_dir/summa/app
applications=$data_dir/applications
icons=$data_dir/icons/hicolor/128x128/apps
mkdir -p "$app_dir" "$applications" "$icons" "$HOME/.local/bin"
for asset in index.html summa summa.png Manrope-LICENSE.txt Node-LICENSE.txt node server.mjs desktop-launch.mjs; do
  install -m 644 "$source_dir/$asset" "$app_dir/$asset"
done
chmod 755 "$app_dir/summa" "$app_dir/node"
ln -sfn "$app_dir/summa" "$HOME/.local/bin/summa"
install -m 644 "$source_dir/summa.png" "$icons/app.summa.training.png"
cat > "$applications/app.summa.training.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Summa
Comment=Mental arithmetic practice
Exec="$app_dir/summa"
Icon=app.summa.training
Terminal=false
Categories=Education;Math;
Keywords=arithmetic;mental;math;training;
StartupNotify=true
DESKTOP
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$applications"
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$data_dir/icons/hicolor" >/dev/null 2>&1 || true
fi
printf '%s\n' 'Installed. Search for Summa in the application launcher.'
