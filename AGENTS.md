# AGENTS.md – SillyBullet mobile

The phone client of SillyBullet. Server, API and the desktop app are in `projects/claude/sillybullet` (read its `AGENTS.md`
and ADRs; this app uses the same API). Decisions here: [docs/adr](docs/adr/README.md). Keep the interface dead simple.

## Commands

See [README.md](README.md). Node **22** (Angular 20 does not support 26; `scripts/lib.sh` finds it in nvm) and Java 21 from
Android Studio. From the agent's PowerShell: `& 'C:\Program Files\Git\bin\bash.exe' --noprofile --norc scripts/selftest.sh`.
Logs are in `logs/`; `E2E_SCREENSHOTS=<folder>` keeps pictures of the end-to-end test.

## Architecture

| Where | What |
| --- | --- |
| `src/app/core` | `ApiService` (fetch with the token), `SessionService` (account, saved session), `EventStream` (SSE over fetch, reconnects), `ChatService` (history, live messages, sending, retries), `MessageFinder` (search and gallery), `UploadService` + `PartSender`, `DownloadService` + `OriginalStore` (the only file that knows the file plugins), `FileKinds` |
| `src/app/login`, `chat`, `media` | The pages; `PhotoViewerComponent` is a dialog |
| `src/app/testing/fakes.ts` | Fakes for tests; injected, never monkey-patched |
| `android/` | The native shell, committed; `npx cap sync` copies the web app into it |

State is in signals. `AppComponent` starts and stops the chat with the session.

## Gotchas

- The WebView's origin is `https://localhost` (iOS: `capacitor://localhost`): the server must list it in `CORS_ORIGINS`.
- Files are picked with plain `<input type="file">`: the camera plugin recompresses photos.
- The message list is a reversed column (`column-reverse`): newest first in the DOM, position 0 at the bottom, `scrollTop`
  negative. That keeps the place when messages, photos or older pages arrive.
- Photos are `<img loading="lazy">` straight from upload-api; originals are downloaded, joined and checked (SHA-256) only to
  open, save or share. Photos over 45 MB are stored in parts and shown by name.
- `ion-button` with `routerLink` needs `IonRouterLink` imported, otherwise the whole app reloads.
- Types are judged by extension; only known media and PDFs are opened with a tap, others go to the share sheet.

## Not done or not verified

Never run on a real phone by the agent: file picker, Save, Share, Open, keyboard, status bar and waking up from sleep need a
check there. Missing: notifications while the app is closed (needs Firebase), "Share to SillyBullet" from other apps, release
signing, iOS.
