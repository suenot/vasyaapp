# Vasyapp on an iPhone, built from source

There is no Vasyapp in the App Store yet. You can build it on a Mac and put it on your own iPhone. The easiest way is to give the job to Claude Code or another coding agent; the same steps by hand are below.

What has been checked: with Xcode 27.3 and Tauri 2.13 the app builds for the iOS 27.3 simulator, starts there and shows its first screen, and the build for a real iPhone finishes without a signature. Signing and running on a real iPhone has not been tried by us. If you do it, tell us how it went in an [issue](https://github.com/suenot/vasyaapp/issues).

## Let Claude Code do it

Open Claude Code in an empty folder on your Mac and paste:

```text
Build the Vasyapp messenger from source and install it on my iPhone.

1. Clone https://github.com/suenot/vasyaapp and follow docs/ios.md in it.
2. Check what my Mac already has (Xcode, Rust, Bun, CocoaPods). Install only what is missing and tell me before each installation.
3. The build needs TELEGRAM_API_ID and TELEGRAM_API_HASH in the .env file. Tell me how to get them at https://my.telegram.org and let me write them into .env myself. Do not ask for them in this chat and do not print the file.
4. First build for the iOS simulator, start the app there and look at a screenshot. Go on only when the first screen is there.
5. Then prepare my iPhone. Tell me one step at a time what only I can do: add my Apple ID in Xcode, connect the iPhone, turn on Developer Mode, trust the developer certificate.
6. Use a bundle identifier of my own instead of com.suenot.vasyapp, as the guide says, build, install the app on the iPhone and start it.

If a step fails, find the cause in the output and fix it before you go on. At the end tell me what is installed, until when the signature is valid and how to renew it.
```

## What you need

- A Mac with [Xcode](https://apps.apple.com/app/xcode/id497799835), opened once so that it installs its components, with the iOS platform (Xcode > Settings > Components). Command Line Tools alone are not enough.
- [Bun](https://bun.sh), [Rust](https://rustup.rs) (stable, through rustup) and [Homebrew](https://brew.sh).
- `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` from [my.telegram.org](https://my.telegram.org).
- For a real iPhone: iOS 16.4 or newer, a cable and an Apple ID. A free Apple ID is enough for your own device; Apple then lets the signature live for 7 days, after which you build and install again. With a paid Apple Developer Program membership it lasts about a year.

## 1. Get the code

```bash
git clone https://github.com/suenot/vasyaapp && cd vasyaapp
brew install cocoapods xcodegen libimobiledevice
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
bun install
```

Create `.env` in this folder with two lines:

```text
TELEGRAM_API_ID=your_api_id
TELEGRAM_API_HASH=your_api_hash
```

## 2. Try it in the simulator

This needs no Apple ID.

```bash
bun run tauri ios init
bun run tauri ios build --target aarch64-sim
xcrun simctl list devices available        # pick an iPhone
xcrun simctl boot "iPhone 17"
open -a Simulator
xcrun simctl install booted src-tauri/gen/apple/build/arm64-sim/Vasyapp.app
xcrun simctl launch booted com.suenot.vasyapp
```

## 3. Put it on your iPhone

1. In Xcode > Settings > Accounts add your Apple ID.
2. Connect the iPhone by cable, unlock it and tap Trust. Turn on Settings > Privacy & Security > Developer Mode; the iPhone restarts.
3. Choose a bundle identifier of your own, because `com.suenot.vasyapp` belongs to this project. Put it into a file next to `.env` (Git ignores it) and create the Xcode project again:

   ```bash
   echo '{"identifier":"com.yourname.vasyapp"}' > ios.local.json
   git clean -fdxq src-tauri/gen/apple
   bun run tauri ios init --config ios.local.json
   ```

4. Let Xcode make the certificate: `open src-tauri/gen/apple/telegram-client.xcodeproj`, select the target, open Signing & Capabilities, turn on "Automatically manage signing" and choose your team. Xcode writes the ID of that team into the project:

   ```bash
   grep -m1 DEVELOPMENT_TEAM src-tauri/gen/apple/telegram-client.xcodeproj/project.pbxproj
   ```

5. Build, install and start:

   ```bash
   export APPLE_DEVELOPMENT_TEAM=YOURTEAMID
   bun run tauri ios run --release --config ios.local.json
   ```

6. If the iPhone does not open the app, allow the developer in Settings > General > VPN & Device Management.

To update, run `git pull && bun install` and repeat step 5. Keep the same bundle identifier, or the iPhone treats it as a new app without your sign-ins.

## What works on the iPhone

The app is the same as on the desktop, with these differences:

- Voice messages are transcribed through Deepgram with your own key; there is no local Whisper.
- There are no voice calls.
- LinkedIn, X, Instagram, Pinterest, TikTok, Threads, Facebook and YouTube comments need your own [Vasya server](https://github.com/suenot/vasya-workspace/blob/main/deploy/local/README.md).
- The app has no push notifications, so nothing arrives while it is closed.

## If the build fails

- **Undefined symbols such as `_init_plugin_` or `_register_plugin`:** Tauri is older than 2.13 while Xcode is 27. Update to the current code of this repository.
- **The deployment target is not supported:** the Xcode project was created by an older version of the app. Run `git clean -fdxq src-tauri/gen/apple` and `bun run tauri ios init` again.
- **"Signing for telegram-client_iOS requires a development team":** `APPLE_DEVELOPMENT_TEAM` is not set in this terminal, or Xcode has no account yet (step 3).
- **`pod` not found:** `brew install cocoapods`. The installation through `gem` that Tauri tries needs administrator rights.
- **A changed setting has no effect:** `tauri ios init` does not rewrite an existing project. Clean the folder as above and run it again.
