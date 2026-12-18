# Changelog

Format: [Keep a Changelog](https://keepachangelog.com), newest first.

## 2026-12-18 – fix: install with more than one device connected

### Fixed

- `./scripts/apk.sh` installs on the phone on the cable when `adb` also sees an emulator or the same phone over Wi-Fi.
  `ANDROID_SERIAL` chooses another one.

## 2026-12-18 – feat: SillyBullet for Android

### Added

- The chat you have on your computers, on the phone: sign in with the same account, create one, or reset the password.
- Text with clickable links; photos shown in the chat; films and any other files. Files of any size go and arrive in their
  original form, one after another, with progress, and can be cancelled or tried again.
- Open, Save (to Documents/SillyBullet) and Share for every file.
- Search in the whole history, by text and file name.
- Media: a gallery of all photos and films; swipe through the photos.
- The chat loads the last 200 messages and older ones while scrolling. Photos load only when they come into view.
- `./scripts/apk.sh` builds the APK and installs it on a connected phone.
