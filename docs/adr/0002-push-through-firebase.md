# 0002. Notifications through Firebase, optional

- Status: Accepted
- Date: 2026-12-19

## Context

The live connection works only while the app is open: Android stops closed apps. The owner wants notifications then, too.

## Decision

- Firebase Cloud Messaging with `@capacitor/push-notifications`; on iOS the same plugin uses Apple's service.
- After signing in the app asks for the permission and gives its token to the server (`POST /api/push-token`), which keeps it
  with the session: signing out ends the notifications.
- Registering without a Firebase project crashes an Android app. `scripts/apk.sh` therefore sets the build flag
  `PUSH_ENABLED` only when `android/app/google-services.json` is there; without it the app works silently.
- Notifications about saved files are local (`@capacitor/local-notifications`) and need no Firebase.

## Consequences

- The sender's device name and up to 200 characters of a message pass through Google. An alternative would be a notification
  without content.
- A permanent background connection was rejected: it needs a permanent notification and costs battery.
