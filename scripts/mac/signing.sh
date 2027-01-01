#!/bin/bash
# What a Mac build is signed with (docs/RELEASING.md, The Mac): with Apple's
# Developer ID certificate in the repository's secrets, it is put in a
# keychain of this run's own and the notarization key in a file, both in the
# runner's temporary folder; without, nothing. Then the build's configuration
# is written (.release-config.json, scripts/release-config.mjs), and what the
# steps after read: `signed` among this step's outputs, and the identity and
# the key's two IDs in the run's environment.
set -euo pipefail

# (a value pasted with the quotes or the line end it was shown with)
for name in APPLE_SIGNING_IDENTITY APPLE_API_ISSUER APPLE_API_KEY; do
  value=$(printf '%s' "${!name:-}" | tr -d '\r\n' | sed -E 's/^[[:space:]"]+//; s/[[:space:]"]+$//')
  export "$name=$value"
done

if [ -n "${APPLE_CERTIFICATE:-}" ]; then
  keychain="$RUNNER_TEMP/meno-signing.keychain-db"
  printf '%s' "$APPLE_CERTIFICATE" | base64 --decode > "$RUNNER_TEMP/certificate.p12"
  security create-keychain -p "$KEYCHAIN_PASSWORD" "$keychain"
  security set-keychain-settings -lut 21600 "$keychain"
  security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$keychain"
  security import "$RUNNER_TEMP/certificate.p12" -P "$APPLE_CERTIFICATE_PASSWORD" -A -t cert -f pkcs12 -k "$keychain"
  security set-key-partition-list -S apple-tool:,apple: -k "$KEYCHAIN_PASSWORD" "$keychain" > /dev/null
  security list-keychains -d user -s "$keychain" login.keychain-db
  rm "$RUNNER_TEMP/certificate.p12"
fi
if [ -n "${APPLE_API_KEY_P8:-}" ]; then
  printf '%s\n' "$APPLE_API_KEY_P8" > "$RUNNER_TEMP/AuthKey.p8"
  export APPLE_API_KEY_PATH="$RUNNER_TEMP/AuthKey.p8"
fi

what=$(node scripts/release-config.mjs .release-config.json)
echo "$what"
case "$what" in
  *"ad hoc") echo "signed=false" >> "$GITHUB_OUTPUT" ;;
  *)
    # (an identity the certificate does not have would be told only after the whole build)
    identities=$(security find-identity -v -p codesigning "$keychain")
    case "$identities" in
      *"\"$APPLE_SIGNING_IDENTITY\""*) ;;
      *) echo "APPLE_SIGNING_IDENTITY is not the name of a valid identity in APPLE_CERTIFICATE" >&2; exit 1 ;;
    esac
    echo "signed=true" >> "$GITHUB_OUTPUT"
    # what the build reads for the notarization (an empty value must not reach it)
    for name in APPLE_SIGNING_IDENTITY APPLE_API_ISSUER APPLE_API_KEY APPLE_API_KEY_PATH; do
      echo "$name=${!name}" >> "$GITHUB_ENV"
    done
    ;;
esac
