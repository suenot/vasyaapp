# VasyaApp

![Vasya and the "Vasya.app, not WhatsApp" story](docs/assets/vasya-comic.jpg)

One messenger client for Telegram, WhatsApp, email, Discord, LinkedIn, X, Instagram, Pinterest, TikTok, Threads, Facebook and YouTube comments, with translation, voice transcription and your own AI agent beside the chat. The desktop app (Tauri 2) and the web version share one SolidJS 2 interface and one Rust engine, [vasya-engine](https://github.com/suenot/vasya-engine).

![VasyaApp in motion: a voice message with its transcript, the agent drafting replies, then WhatsApp and email accounts](docs/assets/vasyaapp-demo.gif)

Telegram, WhatsApp and email in one window. The agent beside the chat reads it and drafts a reply; you send it. Recorded from the clickable demo on [vasya.app](https://www.vasya.app), with invented chats.

The version is in `package.json`; what changed in each release is in [CHANGELOG.md](CHANGELOG.md).

## What it does

- **Telegram, WhatsApp, email, Discord, LinkedIn, X, Instagram, Pinterest, TikTok, Threads, Facebook and YouTube comments in one place.** Accounts sit as icons in a rail on the left; drag them into named folders. With a server the folders are kept on it, so every browser shows the same rail. Each account keeps its own chat list. Telegram connects over MTProto. WhatsApp connects as a personal number linked by QR code (unofficial: the number can be banned), through the official Business Cloud API, or as a read-only chat export. Email works over IMAP and SMTP, with presets for common providers. On a Mac it also takes the mailboxes already set up in Apple Mail, with no password, and Gmail can be added with "Sign in with Google" once you give the engine your own Google OAuth client ([both ways](https://github.com/suenot/vasya-engine#email)). Discord connects as a bot you create in the Discord Developer Portal: its server channels are chats, and Settings > Accounts lists the messages that still wait for an answer (direct messages, mentions, replies, and questions in channels you choose to watch). An agent can read that list and, with your confirmation, post news through the bot. LinkedIn, X, Instagram, Pinterest, TikTok, Threads and Facebook show the messages of your personal account through [linkedin-automation](https://github.com/suenot/linkedin-automation), [x-automation](https://github.com/suenot/x-automation), [instagram-automation](https://github.com/suenot/instagram-automation), [pinterest-automation](https://github.com/suenot/pinterest-automation), [tiktok-automation](https://github.com/suenot/tiktok-automation), [threads-automation](https://github.com/suenot/threads-automation) and [facebook-automation](https://github.com/suenot/facebook-automation), local services that drive the network's own page: conversations, history, new messages and text replies; attachments are listed but not downloaded. X encrypts its messages, so signing in also takes your chat PIN, and a chat you open is marked as read on X; Facebook marks it too, and asks for the PIN of its encrypted chats, which you can skip; on Instagram, TikTok and Threads it stays unread, and Pinterest may mark it. A message to Instagram, Pinterest or Threads has at most 1000 characters. A message request on Threads or Facebook is not listed until you accept it there. YouTube shows the comments under your channel's videos through [youtube-automation](https://github.com/suenot/youtube-automation): one thread of comments is one chat, the list is headed "Public comments", and the field says that everyone can read your reply. All eight are unofficial: the networks' terms forbid automation and they can restrict the account. They work with a self-hosted vasya-server that has the service connected ([setup](https://github.com/suenot/vasya-workspace/blob/main/docs/automation.md)), not with the engine built into the desktop app.
- **Messaging.** Reply, edit, delete, pin and forward messages; pin and archive chats; chat folders and tabs; search in a chat and across chats, contacts and messages. Link previews and date separators.
- **Posts.** Write a post for X, Instagram or TikTok, with photos or a video, and publish it after a confirmation. The result comes back with a link to the post. Needs the automation service of that network; only a person can publish, an agent key cannot.
- **Media.** Photos, videos, voice notes, stickers and documents. Only media on screen is downloaded; files you open jump the queue. Paste images with Ctrl+V. Voice notes recorded in the browser go out as real voice notes in WhatsApp and Telegram.
- **Translation.** Per chat, translate incoming messages into your language and outgoing ones into the contact's; or translate one message from its menu. Hold Enter or the send button for 1.5 s to pick the language to send in. Providers: OpenRouter, any OpenAI-compatible or local server, and Anthropic's API, each with your own key, kept encrypted. See [docs/translation.md](docs/translation.md).
- **Voice transcription.** Deepgram Nova-2 with your own key (Settings > STT; no key is built in), or local Whisper through a sidecar.
- **Phone numbers.** A contact's number shows under the chat title, also for WhatsApp chats WhatsApp keeps under a hidden id. Right-click copies it or hides all numbers on the device. "My QR code" for Telegram and WhatsApp accounts.
- **Agent dock (web version).** A terminal on the right runs your own Claude Code or Codex through [vasya-agent](https://github.com/suenot/vasya-agent), and it sees which chat is open. Settings > AI agents decides what it may do: read or send, which accounts, how long its key lives.
- **Agent pages (web version).** The agent can add pages to the rail, such as a dashboard of who waits for your answer, and change them while you watch: the page updates in place. Pages sit in folders and move like accounts; buttons on a page open the chat. See [docs/agent-pages.md](docs/agent-pages.md).
- **Extensions.** Your own instance can add a banner under the chat header, a card in chat info and chat names from its own code, for example a CRM card for the contact. See [docs/extensions.md](docs/extensions.md).
- **32 interface languages,** right-to-left for Arabic, Persian and Hebrew.

## Run it

### Web version on your Mac

There is no hosted web service. Follow [vasya-workspace `deploy/local`](https://github.com/suenot/vasya-workspace/blob/main/deploy/local/README.md): one script builds vasya-server and this UI and keeps both running on 127.0.0.1, with the agent dock and the personal WhatsApp sidecar next to them. The page opens at `https://vasyapp.local`, and the Install button at the bottom of the left rail makes it an app in Chrome: it also gets the certificate trusted, through the macOS password window.

### Web build against your own server

```bash
VITE_VASYA_API_URL=https://your-api.example.com bun run build   # then serve dist/
```

Open the page, enter your vasya-server URL if the build has none, then sign in with email and password (issues a JWT) or paste an access token. The web version keeps a local copy of your chat list and recent messages in IndexedDB and follows the server's change feed.

### Desktop app

Prerequisites: [Bun](https://bun.sh), Rust (stable), Xcode Command Line Tools on macOS.

```bash
bun install
echo "TELEGRAM_API_ID=your_api_id" >> .env      # from my.telegram.org
echo "TELEGRAM_API_HASH=your_api_hash" >> .env
bun run tauri dev     # development
bun run tauri build   # release build
```

Local Whisper (optional):

```bash
cd src-tauri/stt-sidecar && cargo build --release
```

### Checks

```bash
bun test --conditions=browser ./scripts   # unit tests (bun run test)
bun run typecheck
```

## Deployment modes

The same interface, four ways to run the engine:

1. **Embedded** (desktop default): the engine runs inside the app through Tauri IPC. No server.
2. **Embedded with a local API**: the desktop app also serves the API on 127.0.0.1 (Settings > General > Local API server, token auth), so local agents and MCP can use your running app.
3. **Remote, web**: the browser UI talks to a vasya-server.
4. **Remote, desktop**: the desktop app points at a vasya-server instead of its embedded engine.

The transport is abstracted in `src/transport/`: Tauri IPC on desktop, HTTP and a GraphQL change feed in the browser. Everything is self-hostable.

## API and agents

vasya-server, from vasya-engine, is an API you can drive from code or hand to an AI agent:

- **REST** under `/api/v1`, **GraphQL** (queries, mutations, subscriptions over WebSocket), an **SSE** event stream and an **OpenAPI** spec. `GET /api/v1/health` reports the server version.
- **Agent keys** (`vk_…`) with scopes and an account allowlist, an **audit log** and **idempotency keys**.
- **MCP server** (`src-tauri/vasya-mcp`): 40 tools over the same REST API. Telegram: accounts and sign-in, chats, reading, sending, editing, deleting and pinning messages, pressing bot buttons, media, folders and tabs, search. WhatsApp, email, Discord, LinkedIn, X, Instagram, Pinterest, TikTok, Threads, Facebook and YouTube comments: list accounts and chats, read messages, send text; a person signs these accounts in.

Guide: [docs/api/README.md](docs/api/README.md). Trust model: [SECURITY.md](SECURITY.md) (the server is not end-to-end encrypted).

## Tech stack

- **Interface:** SolidJS 2, TypeScript, Vite 8, `@tanstack/virtual-core` for long lists, xterm.js for the agent dock, IndexedDB for the web copy.
- **Desktop:** Tauri 2 (Rust). The engine comes from vasya-engine by git tag (`src-tauri/Cargo.toml`): Telegram MTProto through grammers 0.8, STT and translation.
- **STT:** Deepgram over HTTPS, whisper.cpp in `src-tauri/stt-sidecar`.

## Releases

Pushing a `v*` tag starts `.github/workflows/release.yml`: it builds the desktop and Android packages into a draft release, publishes it with the notes from CHANGELOG.md once every build has succeeded, and rebuilds [vasya.app](https://www.vasya.app). If a build fails, the release stays a draft.

## iPhone

Vasyapp is not in the App Store yet. [docs/ios.md](docs/ios.md) shows how to build it on a Mac and install it on your own iPhone, with a ready prompt for Claude Code.

## Android

`.github/workflows/release.yml` builds the Android APK on every `v*` tag (or when started by hand in Actions); it needs the `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` repository secrets. Details and a local build: [.github/ANDROID_BUILD.md](.github/ANDROID_BUILD.md).

## Configuration

| Variable | Where | What |
|----------|-------|------|
| `TELEGRAM_API_ID` | `.env`, build | Telegram API id from my.telegram.org (required for Telegram) |
| `TELEGRAM_API_HASH` | `.env`, build | Telegram API hash |
| `VITE_VASYA_API_URL` | web build | vasya-server address to pre-fill |
| `VASYA_GOOGLE_CLIENT_ID`, `VASYA_GOOGLE_CLIENT_SECRET` | environment of the engine (vasya-server or the desktop app), at start | your Google OAuth client of type "Desktop app"; turns on "Sign in with Google" for Gmail |

Deepgram and translation keys are settings in the app, never build inputs.

## Versioning

The product version lives in `package.json`. After a version bump run `bun run version:sync` to write it to the Rust manifest and lock file; `bun run build` checks they match.

## License

[The Unlicense](LICENSE): public domain.

## Author

**Евгений (suenot)**, GitHub [@suenot](https://github.com/suenot)
