#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
base="$PWD"
export CARGO_PROFILE_RELEASE_OPT_LEVEL=1 CARGO_PROFILE_RELEASE_LTO=false CARGO_PROFILE_RELEASE_CODEGEN_UNITS=128
if [[ "${1-}" != --rust-only ]];then
 (cd apps/desktop; ../../node_modules/.bin/vite build)
fi
cd apps/desktop/src-tauri
cargo_args=(--locked --release --features tauri/custom-protocol)
if [[ -n "${Z_VENDOR:-}" ]];then
cargo_args+=(--offline --config 'source.crates-io.replace-with="local-vendor"' --config "source.local-vendor.directory=\"$Z_VENDOR\"")
fi
cargo build "${cargo_args[@]}"
out="$base/z-full/dist/Mindwtr Z Full.app"
mkdir -p "$out/Contents/MacOS" "$out/Contents/Resources"
cp target/release/mindwtr "$out/Contents/MacOS/MindwtrZFull"
cp "$base/apps/desktop/src-tauri/icons/icon.icns" "$out/Contents/Resources/Z.icns"
cp "$base/LICENSE" "$out/Contents/Resources/LICENSE"
python3 - "$out/Contents/Info.plist" <<'PY'
import sys,plistlib
info=plistlib.load(open("Info.plist","rb"))
info.update(CFBundleName="Mindwtr Z Full",CFBundleDisplayName="Mindwtr Z Full",CFBundleExecutable="MindwtrZFull",CFBundleIdentifier="local.zane.mindwtrz.full",CFBundleShortVersionString="1.4.1",CFBundleVersion="1411",CFBundleIconFile="Z.icns",CFBundlePackageType="APPL",NSHighResolutionCapable=True,LSMinimumSystemVersion="13.0",CFBundleURLTypes=[dict(CFBundleURLSchemes=['mindwtr-z-full'],CFBundleURLName='local.zane.mindwtrz.full')])
plistlib.dump(info,open(sys.argv[1],"wb"))
PY
codesign --force --sign - --timestamp=none "$out"
codesign --verify --strict "$out"
