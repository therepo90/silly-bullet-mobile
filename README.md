<img src="src/assets/icon.png" width="96" alt="">

# SillyBullet for phones

**One chat between your phone and your computers.** Send yourself a link, a note, a photo or a whole film, and it is there
on the other device a moment later, in its original quality.

This is the Android app. The desktop app and the server live in
[silly-bullet](https://github.com/therepo90/silly-bullet).

<p>
  <img src="docs/media/phone-chat.png" width="250" alt="The chat with links, a photo and a PDF">
  <img src="docs/media/phone-menu.png" width="250" alt="Holding a message: edit, copy, delete">
  <img src="docs/media/phone-media.png" width="250" alt="The gallery of all photos and films">
</p>

## What it does

- **Live chat** with your other devices; after a lost connection it catches up by itself.
- **Originals**: photos and films are never recompressed. Big files travel in parts, and the receiving device checks the
  SHA-256 of the result.
- **Edit and delete**: hold a message. It changes on every device, also on those that were offline.
- **Media**: a gallery of everything you have sent; swipe through the photos.
- **Search** in the whole history, by text and file name.
- **Save** to Downloads with a notification that opens the file, or **share** to any other app.
- **Notifications** while the app is closed (optional, needs your own Firebase project).

Built with Angular 20, Ionic 8 and Capacitor 8: one code base for Android and, later, iOS.

## Build it

You need Node 22 and Android Studio (for its SDK and Java), and a running
[SillyBullet server](https://github.com/therepo90/silly-bullet#the-server). Put its address into
`src/environments/environment.prod.ts`, then:

```sh
npm install
./scripts/apk.sh
```

This makes `releases/sillybullet.apk`. With a phone connected by USB (Developer options → USB debugging) it is also installed
and started. The server you use must list your e-mail in `ALLOWED_EMAILS`.

### Notifications

Without this step the app works, but a closed app stays silent.

1. In the [Firebase console](https://console.firebase.google.com) create a project and add an Android app with the package
   name `com.repogamesstudio.sillybullet`. Download `google-services.json` into `android/app/`.
2. Project settings → Service accounts → Generate new private key. Give that file to the server as
   `FIREBASE_SERVICE_ACCOUNT` (in base64: `base64 -w0 key.json`). It is a secret: do not commit it.
3. Build and install again. The app asks for the permission after signing in.

The title and the beginning of a message pass through Google on the way to the phone.

## Develop

```sh
npm start                # http://localhost:8100, against a server on localhost:4100
./scripts/selftest.sh    # lint, unit tests, and two phone-sized browsers talking through the real server
npm run icons            # draws the launcher icons and splash screens again
npx cap open android     # Android Studio
```

The self test expects the `silly-bullet` repository next to this one, in a folder named `sillybullet`.

Decisions are recorded in [docs/adr](docs/adr/README.md), changes in [CHANGELOG.md](CHANGELOG.md).

### iOS, later

On a Mac: `npm install @capacitor/ios && npx cap add ios && npx cap open ios`. Not tried yet.

## License

Copyright © 2026 RepoGamesStudio. **All rights reserved** – see [LICENSE](LICENSE). The source code is public so it can be
read, but it may not be used, copied, modified or distributed without written permission from RepoGamesStudio (contact:
[therepo90.github.io](https://therepo90.github.io)).
