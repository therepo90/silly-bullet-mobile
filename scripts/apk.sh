#!/usr/bin/env bash
# Builds releases/sillybullet.apk and, when a phone is connected with USB debugging on, installs and starts it.
# Usage: scripts/apk.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ensure_node
ensure_android

# Notifications need the Firebase project's file; registering without it would crash the app.
push=false
[[ -f android/app/google-services.json ]] && push=true
[[ "$push" == true ]] || echo "! Without notifications: android/app/google-services.json is missing (see README)"
run "Build the web app" build npx ng build --define "PUSH_ENABLED=$push"
run "Copy it into the Android project" sync npx cap sync android
run "Build the APK" gradle bash -c 'cd android && ./gradlew assembleDebug --console=plain'
mkdir -p releases
cp android/app/build/outputs/apk/debug/app-debug.apk releases/sillybullet.apk
ok "releases/sillybullet.apk ($(du -h releases/sillybullet.apk | cut -f1))"

ADB="$ANDROID_HOME/platform-tools/adb"
# The same phone can be listed twice (cable and Wi-Fi), next to emulators: take the one on the cable, else the first.
ready="$("$ADB" devices | tr -d '\r' | awk '$2 == "device" { print $1 }')"
phone="${ANDROID_SERIAL:-$(grep -vE '^emulator-|^adb-|:' <<<"$ready" | head -n1 || true)}"
phone="${phone:-$(head -n1 <<<"$ready")}"
if [[ -n "$phone" ]]; then
  run "Install on $phone" install "$ADB" -s "$phone" install -r releases/sillybullet.apk
  "$ADB" -s "$phone" shell am start -n com.repogamesstudio.sillybullet/.MainActivity >/dev/null
  ok "SillyBullet started on the phone"
else
  echo "No phone connected. Copy the APK to the phone and open it there, or connect it by USB and run this again."
fi
