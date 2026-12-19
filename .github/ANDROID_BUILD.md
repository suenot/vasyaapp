# Android build

The Android APK is built by the `build-android` job of [`workflows/release.yml`](workflows/release.yml).

## When it runs

- On every pushed tag `v*` (a release).
- By hand: Actions > the release workflow > Run workflow.

The APK is uploaded as a workflow artifact (`vasyapp-<version>-android-apk`) and attached to the GitHub release of the tag.

## Repository secrets

| Secret | What | Required |
|--------|------|----------|
| `TELEGRAM_API_ID` | Telegram API id from my.telegram.org | Yes |
| `TELEGRAM_API_HASH` | Telegram API hash | Yes |
| `ANDROID_KEYSTORE_BASE64` | Release keystore, base64 | No |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Keystore password, key alias, key password | With the keystore |

Without `ANDROID_KEYSTORE_BASE64` the job signs the APK with a keystore it generates for that run: fine for testing, but each build has a different signature, so it cannot update an installed APK signed differently.

## What the APK contains

Android has no local Whisper: the job removes the STT sidecar from the bundle, so voice transcription uses Deepgram with your own key (Settings > STT).

## Local build

```bash
# Android Studio with SDK and NDK r25c (SDK Manager > SDK Tools > NDK)
export ANDROID_HOME=$HOME/Library/Android/sdk
export NDK_HOME=$ANDROID_HOME/ndk/<r25c version folder>
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
bun install
bun run tauri android init
bun run tauri android build --apk true
```

The APK lands in `src-tauri/gen/android/app/build/outputs/apk/`. Remove `bundle.externalBin` from `src-tauri/tauri.conf.json` first, as the workflow does, or the build looks for the desktop STT sidecar.

## Troubleshooting

- **NDK not found:** check the "Install Android NDK" step (r25c) or `NDK_HOME` locally.
- **Rust target not found:** the four Android targets above must be installed.
- **No APK:** read the Rust compile errors in the "Build Android APK" step; check that the Telegram secrets are set.
