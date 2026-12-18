# 0001. A Capacitor app with shelter's stack

- Status: Accepted
- Date: 2026-12-18

## Context

The owner wants SillyBullet on Android now and on iOS later, easy to build and to carry over, and accepts a WebView. Their
project `shelter` already uses Angular, Ionic and Capacitor.

## Decision

- Angular 20 (standalone components, signals), Ionic 8, Capacitor 8, npm, Karma with Jasmine: as in `shelter`. A separate
  repository from the server and the desktop app.
- The app calls the server and upload-api with the WebView's own `fetch` and XHR, not with native HTTP: native HTTP cannot
  stream events and would pass film-sized files through the bridge as text. The server therefore allows the app's origins.
- Live messages use the same server-sent events as the desktop, read with `fetch`, because `EventSource` cannot send the
  session token. The connection is opened again whenever the app comes back to the screen.
- Files are sent exactly as the picker gives them, in parts as the desktop does, and checked after downloading.
- The session token is kept in the app's private preferences, which other apps cannot read. Backups are switched off, so it
  does not leave the phone.

## Consequences

- One code base for Android, iOS and, for development, the browser.
- Messages arrive live only while the app is open. Notifications for a closed app need push through Firebase and Apple.
- On a rooted phone the token could be read; the Android Keystore would help there if it ever matters.
- Android removes the GPS position from photos it hands to apps without the permission for it. Everything else in the file is
  the original.
