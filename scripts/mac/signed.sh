#!/bin/bash
# A Mac build signed with the Developer ID, held to what a Mac asks of it
# (docs/RELEASING.md, The Mac): bash scripts/mac/signed.sh <bundle folder>.
# The app's signature holds, with the hardened runtime, Gatekeeper takes it
# as notarized, and Apple's ticket is on it and on the app inside the update
# (a Mac may open either offline). Then the disk image is signed, notarized
# and given its ticket too: Tauri does this for the app only.
set -euo pipefail

app="$1/macos/Meno.app"
codesign --verify --deep --strict --verbose=2 "$app"
about=$(codesign -dv --verbose=2 "$app" 2>&1)
grep -E 'Authority|TeamIdentifier|flags|Timestamp' <<< "$about"
grep -q 'flags=.*runtime' <<< "$about"
spctl -a -t exec -vv "$app"
xcrun stapler validate "$app"
unpacked="$RUNNER_TEMP/update"
mkdir "$unpacked"
tar -xzf "$app.tar.gz" -C "$unpacked"
xcrun stapler validate "$unpacked/Meno.app"

dmg=$(ls "$1"/dmg/*.dmg)
key=(--key "$APPLE_API_KEY_PATH" --key-id "$APPLE_API_KEY" --issuer "$APPLE_API_ISSUER")
codesign --force --timestamp --sign "$APPLE_SIGNING_IDENTITY" "$dmg"
said="$RUNNER_TEMP/notary.txt"
xcrun notarytool submit "$dmg" "${key[@]}" --wait | tee "$said"
if ! grep -q 'status: Accepted' "$said"; then
  xcrun notarytool log "$(awk '$1 == "id:" { print $2; exit }' "$said")" "${key[@]}"
  exit 1
fi
xcrun stapler staple "$dmg"
xcrun stapler validate "$dmg"
spctl -a -t open --context context:primary-signature -vv "$dmg"
