#!/bin/bash
set -euo pipefail
app="${1:?Pass the path to a signed and notarized Panda Studio.app}"
[[ "$(basename "$app")" == 'Panda Studio.app' ]]
plist="$app/Contents/Info.plist"
v=$(/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$plist")
[[ "$v" =~ ^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})$ ]]
[[ "$(/usr/bin/plutil -extract CFBundleIdentifier raw -o - "$plist")" == studio.panda.animation ]]
[[ "$(/usr/bin/plutil -extract CFBundleExecutable raw -o - "$plist")" == 'Panda Studio' ]]
[[ "$(/usr/bin/plutil -extract version raw -o - "$app/Contents/Resources/app/package.json")" == "$v" ]]
cmp "$(dirname "$0")/src/updates.cjs" "$app/Contents/Resources/app/updates.cjs" || {
  echo "Bundle the reviewed updater before signing." >&2
  exit 1
}
/usr/bin/lipo "$app/Contents/MacOS/Panda Studio" -verify_arch arm64
/usr/bin/codesign --verify --deep --strict "$app"
/usr/bin/codesign -dv --verbose=4 "$app" 2>&1 | grep '^Authority=Developer ID Application:'
/usr/sbin/spctl --assess --type execute "$app"
xcrun stapler validate "$app"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
file="$dir/Panda-Studio-$v-Mac.zip"
/usr/bin/ditto -c -k --keepParent "$app" "$file"
shasum -a 256 "$file"
opts=(--draft)
if [[ "${MODE:-draft}" == publish ]]; then
  opts=(--latest)
fi
gh release create "v$v" "$file" --repo lapisdolphin/Panda-Studio "${opts[@]}" \
  --target "${GITHUB_SHA:-main}" --title "Panda Studio $v" \
  --notes "Apple Silicon Mac release. Save your project before updating."
