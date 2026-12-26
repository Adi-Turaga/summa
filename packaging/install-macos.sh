#!/bin/sh
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
app="$HOME/Applications/Summa.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$source_dir/"* "$app/Contents/Resources/"
chmod 755 "$app/Contents/Resources/node"
cat > "$app/Contents/MacOS/Summa" <<'LAUNCH'
#!/bin/sh
set -eu
app_dir=$(CDPATH= cd -- "$(dirname -- "$0")/../Resources" && pwd)
exec "$app_dir/node" "$app_dir/desktop-launch.mjs"
LAUNCH
chmod 755 "$app/Contents/MacOS/Summa"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>Summa</string><key>CFBundleIdentifier</key><string>app.summa.training</string><key>CFBundleName</key><string>Summa</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1.0.0</string></dict></plist>
PLIST
printf '%s\n' 'Installed in ~/Applications/Summa.app'
