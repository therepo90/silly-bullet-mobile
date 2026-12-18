#!/usr/bin/env bash
# Builds releases/sillybullet.apk and, when a phone is connected with USB debugging on, installs and starts it.
# Usage: scripts/apk.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ensure_node
ensure_android

run "Build the web app" build npx ng build
run "Copy it into the Android project" sync npx cap sync android
run "Build the APK" gradle bash -c 'cd android && ./gradlew assembleDebug --console=plain'
mkdir -p releases
cp android/app/build/outputs/apk/debug/app-debug.apk releases/sillybullet.apk
ok "releases/sillybullet.apk ($(du -h releases/sillybullet.apk | cut -f1))"

ADB="$ANDROID_HOME/platform-tools/adb"
if "$ADB" devices | grep -qE 'device$'; then
  run "Install on the phone" install "$ADB" install -r releases/sillybullet.apk
  "$ADB" shell am start -n com.repogamesstudio.sillybullet/.MainActivity >/dev/null
  ok "SillyBullet started on the phone"
else
  echo "No phone connected. Copy the APK to the phone and open it there, or connect it by USB and run this again."
fi
