# Changelog

Format: [Keep a Changelog](https://keepachangelog.com), newest first.

## 2026-12-19 – fix: saving a file no longer opens the alarm settings

### Fixed

- Saving a file no longer opens Android's "Alarms & reminders" settings.

## 2026-12-19 – feat: handwritten icon, licence

### Changed

- New icon with the handwritten "silly", as SillyNotes has.
- Licence: all rights reserved.

## 2026-12-19 – feat: edit and delete, notifications, About

Needs a server from the same day or newer.

### Added

- Hold a message for its menu: edit, copy the text, delete. The change reaches all your devices, also those that were
  offline.
- Saving a file shows a notification; a tap opens the file.
- Notifications about new messages while the app is closed, once a Firebase project is set up (see README).
- About: the author, the version, and where your messages and files are kept.

### Changed

- Files are saved to Downloads/SillyBullet, where the Files app shows them at once.

### Fixed

- The options behind "+" and the other menus were dark grey on dark grey.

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
