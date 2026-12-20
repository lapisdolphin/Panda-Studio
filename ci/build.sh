#!/bin/bash
set -euo pipefail
case "${MODE:-}" in
  build) ;;
  draft|publish)
    for k in CSC_LINK CSC_KEY_PASSWORD APPLE_ID APPLE_APP_SPECIFIC_PASSWORD APPLE_TEAM_ID; do
      [[ -n "${!k:-}" ]] || { echo "Missing mac-release secret $k" >&2; exit 1; }
    done ;;
  *) exit 2 ;;
esac
cd stage
../ci/node_modules/.bin/electron-builder --config ../ci/build.json --mac dir --arm64 --publish never
test -x "../out/mac-arm64/Panda Studio.app/Contents/MacOS/Panda Studio"
