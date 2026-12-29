#!/bin/bash
# Builds build/crownless.apk. Needs Godot 4.6.3 with export templates and an Android SDK set in the editor settings.
# Signing: KEYSTORE, KEY_ALIAS and KEY_PASS. Keep the same keystore or phones will refuse the update.
set -e; cd "$(dirname "$0")/.."; mkdir -p build
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH="${KEYSTORE:?set KEYSTORE}" GODOT_ANDROID_KEYSTORE_RELEASE_USER="${KEY_ALIAS:?set KEY_ALIAS}" GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="${KEY_PASS:?set KEY_PASS}"
godot --headless --path . --export-release Android build/crownless.apk
