# SillyBullet for phones

The phone side of [SillyBullet](https://github.com/therepo90/silly-bullet): one chat shared by your computers and phones.
Text, photos, films and other files arrive in their original quality. Android now, iOS prepared.

Angular 20, Ionic 8 and Capacitor 8 (the stack of `shelter`): a web app in a native shell.

## Put it on a phone

```sh
./scripts/apk.sh
```

It builds `releases/sillybullet.apk`. With a phone connected by USB (Settings → Developer options → USB debugging) it also
installs and starts the app. Otherwise copy the APK to the phone, open it there and allow installing from that source.

The app talks to `https://silly-bullet-api.idontknowhatimdoing.com` (`src/environments/environment.prod.ts`). Sign in with
the account you use on the computer.

## Work on it

```sh
npm install              # Node 22
npm start                # http://localhost:8100, against the local stack: ./scripts/dev.sh in the sillybullet project
./scripts/selftest.sh    # lint, unit tests, and two phone-sized browsers talking through the real server
npm run icons            # draws the launcher icons and splash screens again
npx cap open android     # Android Studio
```

## iOS, later

On a Mac: `npm install @capacitor/ios && npx cap add ios && npx cap open ios`. The server already accepts the iOS app. To
check there: keyboard and safe areas, the list keeping its place while older messages load, and saving files.
