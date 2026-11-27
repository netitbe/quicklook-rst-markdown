#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-only
# Copyright (C) 2026 Netitbe
# Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>
# Builds "Rich Quick Look.app" (host app + Quick Look preview extension) with only the
# Xcode Command Line Tools, ad-hoc signs it and (with --install) installs it to ~/Applications.
set -euo pipefail
cd "$(dirname "$0")"

APP_NAME="Rich Quick Look"
EXT_ID="com.richquicklook.app.preview"
BUILD="build"
APP="$BUILD/$APP_NAME.app"
EXT="$APP/Contents/PlugIns/RichQLPreview.appex"
TARGET_MIN="12.0"
ARCHS=(arm64 x86_64)

rm -rf "${BUILD:?}"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$EXT/Contents/MacOS" "$EXT/Contents/Resources" "$BUILD/obj"

echo "▸ compiling"
for arch in "${ARCHS[@]}"; do
  swiftc -O -target "$arch-apple-macos$TARGET_MIN" -module-name RichQuickLook \
    -o "$BUILD/obj/app-$arch" App/main.swift -framework Cocoa
  swiftc -O -parse-as-library -application-extension -target "$arch-apple-macos$TARGET_MIN" \
    -module-name RichQLPreview -o "$BUILD/obj/ext-$arch" Extension/*.swift \
    -framework QuickLookUI -framework JavaScriptCore -framework UniformTypeIdentifiers \
    -Xlinker -e -Xlinker _NSExtensionMain
done
lipo -create "$BUILD"/obj/app-* -output "$APP/Contents/MacOS/RichQuickLook"
lipo -create "$BUILD"/obj/ext-* -output "$EXT/Contents/MacOS/RichQLPreview"

echo "▸ bundling"
cp App/Info.plist "$APP/Contents/Info.plist"
cp Extension/Info.plist "$EXT/Contents/Info.plist"
cp Resources/*.js Resources/style.css "$EXT/Contents/Resources/"
cp Resources/AppIcon.icns "$APP/Contents/Resources/"
printf 'APPL????' > "$APP/Contents/PkgInfo"

echo "▸ signing (ad-hoc)"
codesign --force --sign - --entitlements Extension/Extension.entitlements "$EXT"
codesign --force --sign - "$APP"
codesign --verify --strict "$APP" && echo "  signature OK"

if [[ "${1:-}" == "--dist" ]]; then
  mkdir -p dist
  rm -f dist/Rich-Quick-Look.zip
  ditto -c -k --keepParent "$APP" dist/Rich-Quick-Look.zip
  echo "✔ dist/Rich-Quick-Look.zip"
elif [[ "${1:-}" == "--install" ]]; then
  DEST="$HOME/Applications"
  mkdir -p "${DEST:?}"
  pluginkit -r "${DEST:?}/$APP_NAME.app/Contents/PlugIns/RichQLPreview.appex" 2>/dev/null || true
  rm -rf "${DEST:?}/${APP_NAME:?}.app"
  cp -R "$APP" "$DEST/"
  LSREG=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
  "$LSREG" -f -R -trusted "$DEST/$APP_NAME.app"
  pluginkit -a "$DEST/$APP_NAME.app/Contents/PlugIns/RichQLPreview.appex"
  pluginkit -e use -i "$EXT_ID" || true
  qlmanage -r >/dev/null 2>&1 || true
  qlmanage -r cache >/dev/null 2>&1 || true
  echo "✔ installed to $DEST/$APP_NAME.app"
  echo "  registered extensions:"
  pluginkit -m -p com.apple.quicklook.preview | grep -i richquicklook || echo "  (not listed yet: open the app once, then enable it in System Settings)"
else
  echo "✔ built $APP   (run ./build.sh --install to install, --dist to zip into dist/)"
fi
