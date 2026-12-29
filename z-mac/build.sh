#!/bin/bash
set -euo pipefail

project="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
dist="$project/dist"
destination="$dist/Mindwtr Z.app"

for resource in main.swift Z.icns web/index.html web/app.js web/app.css; do
    if [[ ! -f "$project/$resource" ]]; then
        printf '缺少打包所需文件 %s\n' "$project/$resource" >&2
        exit 1
    fi
done

mkdir -p "$dist"
stage="$(mktemp -d "$dist/.mindwtrz-build.XXXXXX")"
cleanup() {
    if [[ -e "$stage/previous.app" && ! -e "$destination" ]]; then
        if ! mv "$stage/previous.app" "$destination"; then
            printf '原有应用保存在 %s\n' "$stage/previous.app" >&2
            return 1
        fi
    fi
    rm -rf "$stage"
}
trap cleanup EXIT

bundle="$stage/Mindwtr Z.app"
contents="$bundle/Contents"
resources="$contents/Resources"
mkdir -p "$contents/MacOS" "$resources/web"
cp "$project/Z.icns" "$resources/Z.icns"
cp "$project/../LICENSE" "$resources/LICENSE"
cp "$project/web/index.html" "$project/web/app.js" "$project/web/app.css" "$resources/web/"

cat > "$contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>zh_CN</string>
    <key>CFBundleDisplayName</key>
    <string>Mindwtr Z</string>
    <key>CFBundleExecutable</key>
    <string>MindwtrZ</string>
    <key>CFBundleIconFile</key>
    <string>Z.icns</string>
    <key>CFBundleIdentifier</key>
    <string>local.zane.mindwtrz</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>Mindwtr Z</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0</string>
    <key>CFBundleVersion</key>
    <string>1</string>
    <key>LSMinimumSystemVersion</key>
    <string>13.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
PLIST

swiftc -O -target "$(uname -m)-apple-macos13.0" -o "$contents/MacOS/MindwtrZ" "$project/main.swift"
plutil -lint "$contents/Info.plist"
codesign --force --sign - --timestamp=none "$bundle"
codesign --verify --strict "$bundle"

if [[ -e "$destination" ]]; then
    mv "$destination" "$stage/previous.app"
fi
mv "$bundle" "$destination"
printf '已打包 %s\n' "$destination"
