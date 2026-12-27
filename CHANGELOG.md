# Changelog

## [Unreleased]

## [1.34.0] - 2026-12-27

### Added
- **Publish posts from Vasya.** The pencil button above the chat list has "New Post" once an X, Instagram or TikTok account is connected. Choose the account, write the text, add photos or a video, and confirm. You can close the window while the network takes the post; the result waits there. X takes text, up to four photos or a video; Instagram and TikTok take photos or a video. On TikTok you also choose who sees the post, and on Instagram and TikTok you can mark it as made with AI.
- If the network does not confirm a post, Vasya says so and asks you to look at the profile first. It never sends the same post twice by itself.

Posts need vasya-server 0.18.0 or newer and x-automation 0.3.0, instagram-automation 0.4.0 or tiktok-automation 0.4.0. Only you can publish: agent keys are refused. The services have filled in the real editors of all three networks, but no real post has been published through Vasya yet.

### Changed
- The pencil button offers a Telegram group, secret chat or channel only in a Telegram account.
- The desktop app moves from vasya-engine 0.28.0 to 0.29.0.

## [1.33.0] - 2026-12-27

### Added
- **Vasyapp on your iPhone, built from source.** [docs/ios.md](https://github.com/suenot/vasyaapp/blob/master/docs/ios.md) shows how to build the app on a Mac and install it on your own iPhone, and has a ready prompt that lets Claude Code do the work. It needs iOS 16.4 or newer. The app has been started in the iOS simulator; signing it for a real iPhone has not been tried yet.

### Changed
- Tauri 2.13. With the older version the iOS app did not build with Xcode 27.

### Fixed
- On a phone or in a low window, the top of the "Which account to add?" screen was cut off and could not be scrolled to.
- The sign-in form in Settings > Accounts stays in view when the accounts of other networks load after it.
- The app now tells macOS and iOS why it asks for the microphone and the camera. Without that text iOS stops an app that opens them.

## [1.32.1] - 2026-12-24

The first published version of 1.32. It is the same app as 1.32.0, which was never published because GitHub had no machine for its Intel Mac build.

### Added
- **Facebook messages.** Settings > Accounts > Add account now has Facebook. Your Messenger chats, encrypted ones included, are in the same list as the other messengers. Details and requirements are under 1.32.0 in [CHANGELOG.md](https://github.com/suenot/vasyaapp/blob/master/CHANGELOG.md).

### Changed
- The Intel Mac app is built on an Intel Mac, so a release needs one Apple silicon machine from GitHub and not two.

## [1.32.0] - 2026-12-24

### Added
- **Facebook messages.** Settings > Accounts > Add account now has Facebook next to the other networks: sign in once in the window that opens on the computer with your Vasya server, and your Messenger chats are in the same list as the other messengers, encrypted ones included, with history, new messages and text replies. Facebook may ask for the PIN of your encrypted chats in that window; without it, older encrypted messages stay without text. A chat you open in Vasya is marked as read on Facebook. A message request appears after you accept it on Facebook.
- Agents reach Facebook through the same MCP tools as the other messengers (vasya-mcp 0.7.1).

Facebook needs vasya-server 0.17.0 or newer and the [facebook-automation](https://github.com/suenot/facebook-automation) service, version 1.2.0 or newer. It is unofficial: Facebook's terms forbid automation, and the account can be restricted. The service has read a real Messenger inbox; sending has been checked only with an invented one.

### Changed
- The desktop app moves from vasya-engine 0.27.0 to 0.28.0.

## [1.31.0] - 2026-12-24

### Added
- **YouTube comments, marked as public.** Settings > Accounts > Add account now has YouTube: sign in with Google in the window that opens on the computer with your Vasya server and choose your channel. One thread of comments under a video is one chat. Because these are not private messages, the list is headed "Public comments" instead of the chat tabs, the field asks for a public reply, and a line above it says that everyone can read it.
- vasya-mcp 0.7.0: agents reach YouTube comments through the same tools as the other messengers. `send_provider_message` has a new parameter `public`, which YouTube requires; without it the server publishes nothing.

YouTube needs vasya-server 0.16.0 or newer and the [youtube-automation](https://github.com/suenot/youtube-automation) service, version 0.3.0 or newer. It is unofficial: YouTube's terms forbid automation, and the account can be restricted. The service has read a real channel; a reply has been checked only with an invented page.

### Changed
- The desktop app moves from vasya-engine 0.26.0 to 0.27.0.

## [1.30.0] - 2026-12-24

### Added
- **Threads direct messages.** Settings > Accounts > Add account now has Threads next to the other networks: sign in once, with your Threads or your Instagram login, in the window that opens on the computer with your Vasya server, and your conversations are in the same list as the other messengers, with history, new messages and text replies. A chat you open in Vasya stays unread on Threads. A message can have up to 1000 characters. A message request appears in Vasya after you accept it on Threads.
- Agents reach Threads through the same MCP tools as the other messengers (vasya-mcp 0.6.6).

Threads needs vasya-server 0.15.0 or newer and the [threads-automation](https://github.com/suenot/threads-automation) service, version 1.1.0 or newer. It is unofficial: Threads' terms forbid automation, and the account can be restricted. The service has read a real Threads inbox; sending has been checked only with an invented one.

### Changed
- The desktop app moves from vasya-engine 0.25.0 to 0.26.0.

## [1.29.0] - 2026-12-24

### Added
- **TikTok direct messages.** Settings > Accounts > Add account now has TikTok next to LinkedIn, X, Instagram and Pinterest: sign in once in the window that opens on the computer with your Vasya server, and your conversations, groups and message requests are in the same list as the other messengers, with history, new messages and text replies. A chat you open in Vasya stays unread on TikTok until you reply. Accept a message request on TikTok before you answer it.
- Agents reach TikTok through the same MCP tools as the other messengers (vasya-mcp 0.6.5).

TikTok needs vasya-server 0.14.0 or newer and the [tiktok-automation](https://github.com/suenot/tiktok-automation) service, version 0.3.0 or newer. It is unofficial: TikTok's terms forbid automation, and the account can be restricted. It has been checked with an invented inbox, not yet with a real TikTok conversation.

### Changed
- The desktop app moves from vasya-engine 0.24.0 to 0.25.0.

### Fixed
- Settings > Accounts scrolls to the form when you add an account. With several networks in the list the Sign in button was below the edge of the window.

## [1.28.0] - 2026-12-24

### Added
- **Pinterest direct messages.** Settings > Accounts > Add account now has Pinterest next to LinkedIn, X and Instagram: sign in once in the window that opens on the computer with your Vasya server, and your conversations are in the same list as the other messengers, with history, new messages and text replies. A message can have up to 1000 characters, and a long one takes up to a minute to go out. Pinterest may mark a chat you open in Vasya as read.
- Agents reach Pinterest through the same MCP tools as the other messengers (vasya-mcp 0.6.4).

Pinterest needs vasya-server 0.13.0 or newer and the [pinterest-automation](https://github.com/suenot/pinterest-automation) service, version 0.4.0 or newer. It is unofficial: Pinterest's terms forbid automation, and the account can be restricted. It has been checked with an invented inbox, not yet with a real Pinterest conversation.

### Changed
- The desktop app moves from vasya-engine 0.23.0 to 0.24.0.

## [1.27.0] - 2026-12-24

### Added
- **Instagram direct messages.** Settings > Accounts > Add account now has Instagram next to LinkedIn and X: sign in once in the window that opens on the computer with your Vasya server, and your conversations are in the same list as the other messengers, with history, new messages and text replies. A chat you open in Vasya stays unread on Instagram. A message can have up to 1000 characters, and a long one takes up to a minute to go out.
- Agents reach Instagram through the same MCP tools as the other messengers (vasya-mcp 0.6.3).

Instagram needs vasya-server 0.12.0 or newer and the [instagram-automation](https://github.com/suenot/instagram-automation) service, version 0.3.0 or newer. It is unofficial: Instagram's terms forbid automation, and the account can be restricted. It has been checked with an invented inbox, not yet with a live Instagram conversation.

### Changed
- The desktop app moves from vasya-engine 0.22.1 to 0.23.0.

## [1.26.0] - 2026-12-24

### Added
- **X direct messages.** Settings > Accounts > Add account now has X next to LinkedIn: sign in once in the window that opens on the computer with your Vasya server, and your conversations are in the same list as the other messengers, with history, new messages and text replies. X encrypts its messages, so the same window also asks for your chat PIN. A chat you open in Vasya is marked as read on X.
- Agents reach X through the same MCP tools as the other messengers (vasya-mcp 0.6.2).

X needs vasya-server 0.11.0 or newer and the [x-automation](https://github.com/suenot/x-automation) service, version 0.2.0 or newer. It is unofficial: X's terms forbid automation, and the account can be restricted. It has been checked with an invented inbox, not yet with a live X conversation.

### Changed
- LinkedIn and X share one set of screens and texts, so the next network of this kind needs no new ones.
- The desktop app moves from vasya-engine 0.21.0 to 0.22.1.

### Fixed
- An attachment in a LinkedIn chat offered a download that could never work, and a picture ended as "failed to load". The card now says what it is and that it can be viewed on LinkedIn; X works the same way.
- LinkedIn chats said "online" under the person's name. That was the state of Vasya's own connection; the header now names the network.
- In a private chat a new message no longer repeats the person's name in the chat list, and a picture without text is called a photo there.

## [1.25.0] - 2026-12-23

### Added
- **An Install button for the web version on your Mac.** It sits at the bottom of the left rail in Chrome, Edge and other browsers that can install pages, until Vasyapp is installed. Browsers install a page only from an address they trust, so when the certificate of `https://vasyapp.local` is not trusted yet, the button says why macOS will ask for the password, opens that window, and then goes to the named address. No Terminal command is needed.
- The installed app asks the same way to renew the certificate during its last 30 days, so it does not stop opening when the certificate runs out.

The trust step needs the `deploy/local` web server of vasya-workspace 0.48.0. With an older one, or on a hosted page, the button appears only when the browser itself offers the installation.

## [1.24.0] - 2026-12-23

### Changed
- **Account folders are kept on the server, not in the browser.** Folders, their names and colors, and the order of accounts and agent pages were stored in one browser, so another browser or the installed app showed a flat list. Now every browser that opens your server shows the same rail, and a change appears in the other open ones at once. Folders you already have move to the server by themselves the first time the browser that holds them opens this version. The desktop app without a server keeps them on the device, as before.

### Fixed
- **Telegram accounts signed in on the server show in every browser.** A browser that did not take part in the sign-in showed only the WhatsApp, email, Discord and LinkedIn accounts.

The web version needs vasya-server 0.10.0 for both; with an older server the app works as before. The desktop app moves from vasya-engine 0.20.0 to 0.21.0.

## [1.23.0] - 2026-12-23

### Added
- **The web version on your Mac can be installed as an app.** The page now carries a web app manifest and icons, so Chrome offers "Install page as app" and Vasyapp opens in its own window with its own Dock icon. Chrome needs HTTPS for this: the `deploy/local` installer of vasya-workspace 0.46.0 gives the page the address `https://vasyapp.local`, reachable from that Mac only.
- On a `.local` address the agent dock calls its host over HTTPS on port 8796 of the same name.

### Changed
- **Releases are published as soon as every build is done.** They used to stay drafts until someone published them by hand, so the site kept offering an old version.

## [1.22.0] - 2026-12-23

### Added
- **Mailboxes from Apple Mail, without a password.** Settings > Accounts > Add account > Email lists the accounts already set up in Mail on the Mac where Vasya runs, and each one is added with one button. Mail keeps the sign-in; Vasya reads and sends through it. macOS asks once whether Vasya may control Mail. A sent letter leaves through Mail's own queue, up to about a minute later. Checked against a real Mail with a vasya-server; the permission question of the packaged desktop app was not checked by hand.
- **"Sign in with Google" for Gmail, without an app password.** The sign-in opens in your browser and the account appears when it is done. It shows only when the engine has your own Google OAuth client (`VASYA_GOOGLE_CLIENT_ID` and `VASYA_GOOGLE_CLIENT_SECRET`). Checked against a stand-in for Google, not yet with a live account.
- The account list says when a mailbox comes from Apple Mail or Google.

### Changed
- The desktop app moves from vasya-engine 0.19.0 to 0.20.0. The web version needs vasya-server 0.9.0 for the new ways; with an older server only the password form shows, as before.

## [1.21.0] - 2026-12-22

### Added
- **LinkedIn accounts (web version and vasya-server).** Settings > Accounts > Add account > LinkedIn opens LinkedIn's sign-in window on the computer where your server runs; after that the conversations of your personal account sit beside the other messengers: chat list with unread counts, history, new messages as they arrive, and text replies. The account row follows the sign-in and offers "Sign in again" when LinkedIn ends the session. Attachments are listed by name but not downloaded. It is unofficial: LinkedIn's terms forbid automation and it can restrict the account, and the app says so before you sign in. Needs vasya-engine 0.19.0 (vasya-server 0.8.0) and the [linkedin-automation](https://github.com/suenot/linkedin-automation) service. The engine built into the desktop app does not offer LinkedIn. Checked against a stand-in service with invented conversations, not yet with a live account.

### Changed
- The desktop app moves from vasya-engine 0.18.2 to 0.19.0. vasya-mcp 0.6.1 names LinkedIn in its tool descriptions; agents read and send there with the same provider tools.

## [1.20.1] - 2026-12-22

### Fixed
- **Plain private messages show up in an open chat at once (desktop).** Telegram sends a private message without buttons or media in a short form, and the engine filed it under a chat that does not exist: the chat list showed it as the last message, but the open chat did not get it until it was loaded again, and a notification about it pointed to the wrong chat. Such messages now also carry their sender. The app moves from vasya-engine 0.17.0 to 0.18.2; for the web version the fix is in vasya-server 0.7.2.

## [1.20.0] - 2026-12-22

### Changed
- **"Translate to …" offers the contact's language in more chats.** The app guesses it from the country code of a phone number, and until now it knew the number only in one-to-one chats with a number id or a title that is the number. Now a number written inside a title counts too, so a group or business chat such as "Cargo Kyiv | +380…" offers Ukrainian. In a one-to-one chat the header and chat info show that number as well.

## [1.19.0] - 2026-12-22

### Added
- **MCP tool `press_button`** (vasya-mcp 0.6.0, scope `messages:send`): an agent presses an inline button under a bot's message, by its text or its place, and gets the bot's answer. `get_messages` now shows the buttons a bot attached, so an agent can go through a bot's whole dialog, not only the text part. Needs vasya-engine 0.18.0 (vasya-server 0.7.0) on the server. 40 tools now. The app's own screens are unchanged.

## [1.18.1] - 2026-12-21

### Fixed
- **Telegram chat pictures in the web version.** The web version showed only letters for Telegram chats: the server sends the chat list without pictures and serves each one on request, and the page never asked for them. Now a chat's picture loads when its row comes near the screen, three at a time, the rows on screen first (also after a fast scroll), and stays for the session. A row that leaves before its turn is dropped from the queue, so scrolling through a long list does not download every picture it passed. A chat without a picture is not asked again for ten minutes; when the server asks to wait (429 with Retry-After) the page waits that long and tries again, twice as long after each failure in a row, up to ten minutes. The chat list, search results, the chat info panel and the forward dialog show them, and removing an account frees its pictures. Use it with vasya-engine 0.17.1 (vasya-server 0.6.1): older servers find no picture for many channels and groups, and walk every dialog of the account for a chat they have not listed, which trips Telegram's FLOOD_WAIT. The desktop app is unchanged: it saves pictures itself.

### Changed
- **The README shows the app in motion.** Under the intro, an animated GIF of the interface: a voice message with its transcript, the agent drafting a reply that you insert and send, then the same in WhatsApp and email. `scripts/readme-demo-gif.py` records it again from the clickable demo on vasya.app when the interface changes.

## [1.18.0] - 2026-12-20

### Added
- **Discord.** Settings > Accounts > Add account > Discord takes a bot token (create the bot in the Discord Developer Portal and switch on Message Content Intent). The bot's server channels appear as chats ("Server · #channel"), you read and write in them like in any other messenger, new messages arrive live, and scrolling up loads older ones. The bot's page in Settings shows whether it is connected (and what to do when Discord refuses the connection), lists the messages that still wait for an answer (direct messages, mentions, replies to the bot, and unanswered questions in the channels you tick) and lets you choose those channels. A message leaves the list once the bot writes in that channel. Needs vasya-engine 0.17.0 (the desktop app is rebuilt on it, so the web build must run vasya-server 0.6.0 or newer).
- **MCP tool `get_discord_waiting`** (vasya-mcp 0.5.0, scope `messages:read`): an agent reads the same waiting list, and posts news or answers with `send_provider_message`; you confirm what gets published. 39 tools now.

### Changed
- The desktop app uses vasya-engine 0.17.0 (was 0.14.4): it carries the WhatsApp, email and sync fixes of 0.15 and 0.16 too.
- Messages that say a feature is "not available yet" for an account now name the right network instead of always saying email.

## [1.17.0] - 2026-12-20

### Added
- **"No time limit" for the agent session key.** Settings > AI agents > Session key lifetime has a new last choice, and it is what a fresh install starts with, so a long session of Claude Code or Codex is not cut off when its key runs out. A lifetime you already picked stays as it was. Needs vasya-agent 0.5.0.

## [1.16.0] - 2026-12-19

### Added
- **Pages from the agent in the left rail.** The agent in the dock can now add pages to the rail: a dashboard of who waits for your answer, a task list, a chart. A page shows in place of the chat list and chat, and changes in place while you look at it when the agent edits it, at the same scroll position, with no reload. Pages sit in rail folders like accounts (the agent can put one into the folder of an account) and move by drag; buttons on a page open the chat they name. A page runs in a sandboxed frame and cannot read the app or its token. Needs vasya-agent 0.4.0; see [docs/agent-pages.md](docs/agent-pages.md).

### Changed
- **README and docs describe the app as it is.** The README said Tauri with React 19, Telegram only, npm commands and 29 MCP tools. It now covers Telegram, WhatsApp and email, SolidJS 2, the agent dock, extensions, 32 languages, translation with several providers, Bun commands and 38 MCP tools. `docs/translation.md` describes the provider list, one-message translation and the current API; `docs/api/README.md` lists all 38 tools and the `messages:edit` and `messages:delete` scopes; `.github/ANDROID_BUILD.md` describes the release job that really builds the APK.

## [1.15.3] - 2026-12-19

### Fixed
- **A WhatsApp contact with a hidden id shows its number, also when it has a name.** WhatsApp often keeps a chat under a hidden `<digits>@lid` id; when the contact had a name, the chat header and chat info showed no number, and extensions got no `phone` in the chat context, so a CRM extension could not find the contact. The app now takes the number the server keeps for such chats (vasya-engine 0.16.0) and uses it first in the header, chat info and the extension context.

## [1.15.2] - 2026-12-19

### Fixed
- **A chat found in search opens on click,** also when it is not in your chat list: a person you have no dialog with, a public channel or group from global search, or the chat of a message found in search. Before, the panel stayed on "Select a chat".
- **Right-click works on global search results and found messages again:** View profile, Pin, Add to Favorites, Mute and Archive.
- **The chat list is complete again.** With vasya-engine 0.15.1 the app no longer gets stuck on the first 500 chats after one of your accounts was logged out and added back, so chats you search for by name show up in "Contacts and Chats".
- WhatsApp search shows only your own chats and contacts. The global and message sections need Telegram's server search and only showed an error there.

## [1.15.1] - 2026-12-19

### Fixed
- **Interface scale other than 100% no longer pushes part of the app off screen.** At 125% the window showed only part of the app: the agent tab on the right and the QR and settings buttons at the bottom of the rail were cut off. The layout now fits the window at any scale.
- Spellcheck is really off where it was meant to be: the message box, chat search and the settings fields for keys, paths and names. Before, the setting was dropped when the page was built and the browser underlined words anyway.
- The photo in the image viewer and the avatar viewer can no longer be dragged out with the mouse.

## [1.15.0] - 2026-12-19

### Changed
- **The plus in the rail opens a small menu beside it:** Telegram, WhatsApp or Email, each with its icon and a one-line hint. Your chats stay on screen; before, the plus swapped the whole window for a full-screen chooser.
- **Telegram sign-in opens as a dialog over the app.** Escape or the close button cancels it. WhatsApp and Email open their form in Settings over the app. The first-run chooser, shown when there are no accounts yet, has the service icons too.
- **Folders show their names.** A closed folder has its name under the tile, an open one has it on top in place of the folder icon; a folder without a name shows a small arrow that closes it. A folder made by dropping one account onto another asks for its name at once, such as "Work" or "Home": Enter keeps it, Escape skips it.

### Fixed
- Signing in again to a Telegram account that is already in the list no longer leaves the sign-in screen open.

## [1.14.0] - 2026-12-19

### Added
- **"My QR code" works for WhatsApp accounts.** It shows a QR of `https://wa.me/<number>`: a phone camera that scans it opens a WhatsApp chat with you. Before, the dialog asked for a Telegram username and showed no code. The number comes from the engine (vasya-engine 0.15.0 and later), so the code appears for an account linked to your phone while it is online; an account that is not linked, or not a phone-linked kind, says why there is no code.

## [1.13.0] - 2026-12-19

### Added
- **Folders for accounts in the rail.** Drop one account onto another to put both in a folder, as on a phone home screen. A closed folder is one tile with small pictures of up to four accounts. Click it and it opens downward in the same column, so every account in it stays in view. The folder holding the open account keeps the bar beside it while closed.
- **Drag to arrange.** Drag an account up or down the rail, into a folder, out of it or within it, or drag a whole folder. A line shows where it lands, and a closed folder opens if you hold an account over it. Escape cancels. On touch screens, hold an account to pick it up. With the keyboard, Alt+Up and Alt+Down move the focused account or folder.
- **Folder names and colors.** Right-click a folder for Folder settings: a name (by default it lists the accounts inside) and one of eight colors. The same menu opens or closes the folder or ungroups it. An account's menu has New folder, Move to a folder and Remove from folder.
- The order and folders are kept on this device. An account you log out of leaves its folder, and a folder left empty goes away.

## [1.12.0] - 2026-12-19

### Changed
- **Accounts live in a rail on the left.** Your accounts are round icons in a narrow column at the window's edge, as in Telegram or Discord: the open one is marked with a bar, a right-click opens its menu, the plus adds one. Chat folders (in the vertical folder layout), your QR code and Settings sit in the same rail, so the chat list header keeps only the search field (⌘K) and the new chat and select buttons.
- **Chat info opens beside the chat and can be resized.** Click the chat name in the header to open or close it. Drag its edge to make it wider or narrower (double-click resets), and the width is remembered. In narrow windows it slides over the chat; on phones it takes the whole screen.
- **The chat info panel is tidier.** A large photo with the name and status, then one card with the phone, username, type and id, then translation and extension sections in the same card style. Nothing is shown twice.
- **All text fields look the same.** Inputs, text areas and drop-down lists in login, settings, dialogs and search share one filled style with a clear focus ring, in every theme and in right-to-left languages.
- **The chat header has two lines:** the name, then status, phone and the extension line together, so long labels no longer push the name out of view.

### Added
- Extensions can build chat info sections from the client's own classes; the structure is in "Example" of `docs/extensions.md`.

## [1.11.0] - 2026-12-18

### Added
- **Extensions can name chats.** A contact that the messenger shows only as a hidden number ("Contact ...5598") can now get a real name from an extension of your instance: the company, a short line about it and the phone. The name shows in the chat list, the chat header and the chat info panel; the chat's own title stays in the tooltip, and search, sorting and what agents see keep using it. Groups and channels keep their titles. With no extension naming chats, nothing changes. See "Chat names" in `docs/extensions.md`.

## [1.10.0] - 2026-12-18

### Added
- **A banner slot for extensions under the chat header.** An extension can now draw a full-width row between the chat header and the messages (`chat-banner`), for content longer than one line, such as a card about the contact. The header keeps its height, the messages move down to make room, and the row scrolls past 40% of the window height. The small `chat-header` slot stays for one short line. With no extension using it, nothing changes. See `docs/extensions.md`.

## [1.9.0] - 2026-12-18

### Added
- **Extensions for your own instance.** The client can load optional extensions that your instance serves from `/extensions/index.json`, so you can add features for your own work without forking the client. An extension draws into two places: a section at the bottom of the chat info panel and a small area next to the phone in the chat header, and it learns which chat is open (account, messenger, chat, phone). With no extensions served, nothing changes. Contract, an example and a security note: `docs/extensions.md`.

## [1.8.1] - 2026-12-18

### Fixed
- The phone number now shows for WhatsApp chats whose chat id is the bare number (the usual case for chats you started), not only for number ids with a `@s.whatsapp.net` suffix. In 1.8.0 such chats showed no number.

## [1.8.0] - 2026-12-18

### Added
- **A contact's phone number is always on screen** when the chat names it: under the contact's name in the chat header and in a Phone row of the chat info panel. Right-click the number for a small menu: copy it, or hide it (and show it again). Hidden numbers show as dots with the last two digits; the choice is remembered on this device.

## [1.7.0] - 2026-12-18

### Added
- **View profile** in the right-click menu of a chat: it opens the chat and its profile panel in one step, so you no longer have to open the chat first and then click its header.

## [1.6.0] - 2026-12-18

### Added
- **Settings > AI agents.** You decide what Claude Code and Codex may do in the agent dock: switch each agent on or off, read only or read and send messages, all accounts or only the ones you tick, and how long a session key lives (1 hour to 7 days). Changes apply at once; one that narrows the rules closes the sessions it breaks. The same screen lists the active agent keys with Revoke and makes a permanent key that is shown once, so a Claude Code or Codex started outside the dock can use vasya-mcp. Needs vasya-agent 0.3.0. Editing, deleting and forwarding messages stay out of reach of every agent key made here.

### Changed
- An agent you switched off disappears from the dock, and the dock says why when none is left.

## [1.5.1] - 2026-12-18

### Fixed
- 1.5.0 was tagged with `src-tauri/Cargo.lock` still at 1.4.0, so `bun run build` stopped at the version check ("Version drift"). All manifests are in sync again.

## [1.5.0] - 2026-12-18

### Added
- **Delete messages in personal WhatsApp chats.** The context menu and the selection bar now delete on a linked WhatsApp number instead of answering "'delete_messages' is not available for WhatsApp accounts yet". Your own messages disappear for everyone in the chat; a message from someone else is removed only from this app's history (the phone keeps it). Needs vasya-engine 0.14.6.

## [1.4.0] - 2026-12-18

### Added
- **No sign-in on the local install.** The web UI at 127.0.0.1:8791 now connects to the vasya-server next to it by itself: its own web server hands over the address and token (`GET /local-config`), so a cleared browser no longer brings back the "Access token" form. Only this page can read them: the answer carries no CORS headers, and it is given only to a same-origin request with the loopback host name. The API keeps its token, so other sites open in the browser still cannot send messages through it. A hosted build has no such endpoint and keeps the form; a config chosen for another server is left alone.

## [1.3.0] - 2026-12-17

### Added
- **Translate one message.** Right-click a message and pick "Translate to …": your app language, English, or the contact's language. The translation shows under the message with "Show original" and "Hide translation"; nothing is translated unless you ask. The contact's language is guessed from the country code of their phone number, so it appears only in one-to-one chats where the number is known (WhatsApp number chats, or a title that is the number); groups, WhatsApp `@lid` chats and Telegram show the other two. It uses the provider set up under Settings → Translation (for example Anthropic with your own key, kept encrypted on your server).
- **Choose the language when sending.** Hold Enter or the send button for 1.5 s and pick: send as typed, or translated into your app language, English or the contact's language. A short Enter now sends when the key is released.
- The menu and the picker are translated into all 32 languages.

### Changed
- The agent dock opens from a tab on the right edge of the window, where the dock is, instead of the `>_` button in the sidebar. Ctrl+` still works.

## [1.2.0] - 2026-12-17

### Added
- **Agent dock.** A resizable panel on the right runs your own Claude Code or Codex in a terminal beside your chats. Open it with the `>_` button in the sidebar or Ctrl+`. The agent sees what is on screen (the open account, chat and forum topic), so a question like "what is this chat about" is answered about the chat you are looking at. It can open a chat or switch the account in this window, and it reads your chats through the Vasya MCP tools; sending a message still asks you first. It needs vasya-agent running on the same computer (`http://127.0.0.1:8792`). Web app only: the desktop app does not have it yet.
- The dock keeps its width and open state, attaches to the same agent session after a reload, says when the agent is not running or nothing is installed, and switches between Claude Code and Codex when both are installed. Shift+Enter makes a new line in the agent's prompt. The terminal code (xterm) loads only when the dock opens for the first time.
- The dock is translated into all 32 languages.

## [1.1.0] - 2026-12-17

### Added
- The web app's address follows the open account, chat and forum topic: `/a/<account>/c/<chat>/t/<topic>`. Reload opens the same chat, back and forward move between the chats you opened, and a copied link opens that chat in its account. The address holds the server's opaque account ids, never phone numbers; an unknown account or a malformed address falls back to what is open. A web host must answer these paths with `index.html` (SPA fallback). The desktop app has no address bar and is unchanged (#36).

### Fixed
- Desktop: a notification click from another account now opens its chat. Before, the account switch closed the chat right after it opened (#36).

## [1.0.2] - 2026-12-17

### Fixed
- In-chat search finds messages in WhatsApp and email chats and in a Telegram account that is offline on the server. Before, these chats always showed 0, because only the server was asked and it searches connected Telegram accounts only. Now the messages on the device are searched too (case ignored, е and ё treated alike) and shown at once; server hits from older history are merged in when they arrive (#31).
- The desktop app runs engine v0.14.4: a dropped Telegram connection with a request in flight no longer overflows the stack and closes the app (#33).

## [1.0.1] - 2026-12-17

### Fixed
- Dropping a queued media download (scrolled out of view, or trimmed when another chat opens) no longer leaves an unhandled "cancelled" rejection in the browser console. The bug came from 0.29.1; nothing changes for the user.

## [1.0.0] - 2026-12-17
Vasya 1.0. The interface is rewritten in SolidJS 2 and keeps a local copy of your chats and recent messages, so it starts, opens chats and shows what you send without waiting for the server. It looks and works like 0.29.1. The alpha entries below describe the steps; this entry lists what changed since alpha.2.

Measured in the web app against a local server with 1,611 chats (`docs/perf.md`): the chat list is on screen about 60 to 100 ms after a reload; a chat opens 8 to 24 ms after the click, also with 10,000 messages cached; your sent message appears in the same frame as the key press; after a lost connection the app continues from where it stopped instead of loading the whole list again.

The change feed needs vasya-server from vasya-engine 0.14.0 or newer. With an older server the web app works as 0.29.1 did.

### Changed
- **The desktop app runs engine v0.14.3** (was v0.8.0). It brings these fixes to the desktop: marking a supergroup as read works again, switching accounts no longer runs into Telegram flood limits, and malformed or placeholder account ids are no longer claimed. The local API toggle in Settings serves the v0.14 server, with the chat cache and the GraphQL change feed. The desktop window keeps the 0.29 data path: the change feed over Tauri IPC would drop chat photos, because the cached chat rows have no local avatar files yet. It is planned after 1.0.

### Added
- The message field grows with its text up to 200 px; the 0.29 field stayed one line high and scrolled.
- `scripts/parity/functional.py` runs 24 action checks (hotkeys, settings, search, history paging, reply, selection, forward, composer, viewers, forum, login screens, account switch) on a build against a live server without sending or changing anything on the account. `docs/v1-parity.md` has 25 items ticked.
- `scripts/perf/send-probe.py` times send to paint and the 10k cached messages budget without sending anything: a deny-by-default route answers sends inside the browser. Your sent message shows in the same frame as the key press (3 to 16 ms). With 10k messages cached, warm start shows the chat list in 59 to 99 ms, and a chat opens in 8 to 24 ms after the click. See `docs/perf.md`.

### Fixed
- **Escape closes only the top layer.** Escape in the image viewer, a dialog, a menu, the in-chat search or the edit bar also closed the open chat (0.29 did the same).
- Enter in the in-chat search keeps the found message highlighted: the timer of the first jump cleared the highlight of the next one.
- Escape in the chat list search drops focus from the hidden field, so the next hotkeys work.
- The forward dialog listed no chats when the change feed was on.
- Firefox no longer reports a notification permission request outside a user gesture: the request waits for a click or a plain key, not a modifier or a shortcut.
- Logging out of an account on this device also drops its chats and messages from the browser's local copy; before, they stayed in IndexedDB.

### Security
- `SECURITY.md` describes the two new copies of your messages: the server cache (contents sealed with a key derived from the master key) and the browser copy (not encrypted by the app, dropped on log-out).

## [1.0.0-alpha.2] - 2026-12-17
### Added
- **The web version keeps a local copy of your chats and recent messages** and follows the server's change feed over one WebSocket (`subscription changes`, graphql-transport-ws). The chat list shows at once on start, a chat opened before shows its last messages before the server answers, and edits and deletions made on another device appear in an open chat. After a lost connection the app continues from where it stopped instead of loading the whole list again. The copy lives in the browser's IndexedDB: every account's chats and the newest 200 messages of each chat.
- Against a local server with 1,611 chats: the list is on screen 77 ms after a reload with an empty localStorage, and chats open in 11 to 48 ms.
- The feed needs vasya-server from vasya-engine 0.14.0. With an older server the app works as in alpha.1.

### Fixed
- The Android release build no longer stops at "Setup Android SDK": it asked sdkmanager for the retired `tools` package.

## [1.0.0-alpha.1] - 2026-12-17
First pre-release of 1.0.0. The interface is rewritten from React 19 to SolidJS 2 and looks and works like 0.29.1. It is published so the rewrite can be tried before the new sync arrives in later alphas.

### Changed
- **The interface runs on SolidJS 2 instead of React.** When data changes, only the parts of the screen that show it are updated; components are not re-rendered. Every screen keeps the markup and styles of 0.29.1. A scripted side-by-side run against 0.29.1 (`scripts/parity`) shows the same screens: the chat list, open chats, menus, all 12 Settings sections, the light theme and Arabic right-to-left layout. `docs/v1-parity.md` lists what is checked so far.
- The app downloads less: 660 KB of JavaScript, 187 KB compressed (0.29.1: 788 KB and 217 KB).
- Against the same server, the chat list and chat opening are as fast as in 0.29.1 (about 80 ms to the list on a warm start, 5 to 60 ms to open a chat). The large speed-up comes from the server's chat and message cache in vasya-engine 0.14.0; the client cache and delta sync follow in the next alphas.
- Folder tabs in Settings are reordered with a small built-in drag handler, and QR codes are drawn as SVG by `uqr`, so React-only libraries are gone.
- The project uses Bun for installs, scripts and tests (`bun.lock` replaces `package-lock.json`).
- Release builds from a tag with a suffix (such as `v1.0.0-alpha.1`) are marked as pre-releases.

## [0.29.1] - 2026-12-17
### Fixed
- **A reload opens your account, not the "Which account to add?" screen.** Starting to add an account and not finishing it (a reload, a closed window) left no account open, so the app looked signed out until you pressed Cancel. Now the app returns to the account that was open before. If the open account is removed on the server, the next account opens instead of the add screen.
- The web version no longer logs "[STT] Failed to load settings" on every load: speech-to-text settings belong to the desktop app, and the web version keeps the defaults.

## [0.29.0] - 2026-12-17
### Added
- **The app shows its version** at the foot of the Settings sidebar ("Vasyapp 0.29.0"), and the web version also shows the server it talks to ("vasya-server 0.2.3", from vasya-engine 0.13.3). A screenshot or a bug report now maps to a release and its changelog entry. The version text can be selected and copied.
- The browser console logs "Vasyapp 0.29.0" at start.

### Changed
- vasya-mcp 0.4.1 reports the version from its package.json in the MCP server info instead of a number written in the code.
- A test keeps package.json, the Tauri Cargo.toml and Cargo.lock on the same version.

## [0.28.0] - 2026-12-16
### Added
- **Settings > Accounts**: one page with every account of every network (Telegram, WhatsApp, email), grouped by network. Open an account, add a new one of any network or remove one you no longer use. It is the first item in Settings.
- Networks come from one catalog that drives the add-account picker, the Accounts page and the account menu, so a new network (social networks are next) shows up everywhere at once.

### Changed
- Settings > Messengers is replaced by Accounts. The small WhatsApp chat reader inside Settings is gone: "Open" switches to that account and shows its chats in the main window.
- Adding a Telegram account from Settings opens the sign-in screen; Cancel returns to the account you had open.

### Fixed
- The account circle menu used the Telegram sign-out for every account. WhatsApp and email accounts are now removed through their own service, and the menu asks before removing.
- In Arabic, Persian and Hebrew the Settings close button no longer covers the back arrow.
- The account circle tooltip no longer shows a double space when there is no last name.

## [0.27.2] - 2026-12-16
### Fixed
- Folder tabs fit the sidebar in every language: the first tab reads "All" (the full "All chats" shows on hover), tabs sit closer together and the unread count follows the label.
- When tabs still do not fit, the edge that hides more of them fades out, the mouse wheel scrolls them sideways and the chosen tab scrolls into view; right-to-left languages fade the correct side.

## [0.27.1] - 2026-12-16
### Fixed
- Strings that stayed in English in every language are now translated: the message menu (Reply, Copy, Edit, Pin, Forward, Select, Delete), the chat menu (Mute, Mark as read, Leave group or channel, Delete chat), the chat search field, the photo viewer buttons, the selection bar, the error screen and the WhatsApp Cloud API fields.
- The chat list and notifications name attachments in the interface language (Photo, Voice message, Sticker...) instead of English, and switch at once when the language changes.

### Changed
- A test fails when the code asks for a translation key that has no English string.

## [0.27.0] - 2026-12-16
### Added
- **32 interface languages.** Besides English and Russian: Ukrainian, Simplified Chinese, Japanese, Korean, Spanish, Portuguese (Brazil), French, German, Italian, Polish, Dutch, Turkish, Arabic, Persian, Hebrew, Hindi, Indonesian, Vietnamese, Thai, Czech, Swedish, Danish, Norwegian Bokmål, Finnish, Romanian, Hungarian, Greek, Bulgarian, Kazakh and Uzbek. Every string is translated; a string missing in a future release falls back to English.
- On first launch the app opens in the system language. A language picked in Settings or on the sign-in screen is remembered.
- Arabic, Persian and Hebrew turn the layout right-to-left.
- The web version's server connection screen is translated and has the language picker too.
- Speech recognition and the translation target list offer the same languages, named in the interface language.
- Dates in the chat list and in messages follow the interface language.

### Changed
- A language is downloaded only when chosen, as its own file of about 9 KB gzipped, so the main bundle does not grow.
- `npm run test:locales` checks every locale: no unknown or empty keys, the same `{placeholders}` as English.

## [0.26.3] - 2026-12-16
### Fixed
- **Chat folders and tab order are kept per account and saved again.** The folder store called the engine without an account, so the desktop app never loaded or saved them, and the web version wrote to a wrong account and logged "Failed to save tabs" on every start. Folders and tabs now belong to the active account and reload when you switch; a folder tab of the previous account falls back to "All". WhatsApp and email accounts keep their own folders too.

## [0.26.2] - 2026-12-16
### Fixed
- The native app manifests carry the version again: 0.26.1 left them at 0.26.0, so its build stopped at the version check. No other changes.

## [0.26.1] - 2026-12-16
### Fixed
- **Voice notes are sent and play.** Before, a second recorder took over when recording started, the real one was stopped, and an empty 161-byte file went out. Now one recorder runs from tap to send. The recording is repacked into Ogg Opus in the browser (no re-encoding), so WhatsApp gets a voice note with its length and waveform, and Telegram gets a voice message. A tap on the mic shorter than half a second sends nothing.
- The voice player no longer shows "Infinity:NaN" for a recording whose file has no stored length; it finds the length before showing it.
- **Switching accounts shows that account's chats.** Every account's saved list pointed at one shared array, so one account's chats appeared under another. Saved lists from older versions are reset once. While a list loads you see skeletons; going back to an account opened in the last minute is instant; if chats were lost on the way, the full list is fetched when loading ends.
- Chat avatars are applied only to the account they belong to.

## [0.26.0] - 2026-12-16
### Fixed
- **Chats of two accounts no longer mix**: a chat list still loading for the account you just left (Telegram) could land in the list of the account on screen (WhatsApp). Load events are now tied to their account, and a late answer for the old account is ignored.

### Added
- More skeletons: older messages loading while scrolling up, photos / stickers / voice notes that are being fetched, forum topics, and the search result sections.

### Removed
- The CIS mail providers (Yandex, Mail.ru and its aliases, Rambler, ukr.net) from the email presets.

## [0.25.0] - 2026-12-16
### Added
- **Skeletons instead of "Loading…"**: switching account now hides the old account's chats and the open chat at once and shows a chat-list skeleton until the new data arrives; the same shimmering placeholders are used while a chat's messages load, in the new-chat dialog and in the messenger settings lists.

### Fixed
- The ring around an account avatar on hover is in the messenger's colour (Telegram blue, WhatsApp green, email black) instead of white.

## [0.24.0] - 2026-12-16
### Added
- **Email presets**: type the address and the IMAP / SMTP servers and ports are filled in for Gmail, Outlook / Hotmail / Live, Yahoo, iCloud, Yandex, Mail.ru, GMX, Web.de, Fastmail, Zoho, AOL, mailbox.org, Posteo, Rambler, ukr.net, Seznam, WP. A short hint says what the provider needs (app password, IMAP switched on). Unknown providers get server hints in the empty fields. Proton shows why it cannot work yet (only through the local Bridge).
- Changing the address re-fills the servers until you edit one of them by hand.

## [0.23.0] - 2026-12-16
### Added
- **Theme "Auto (by account)" is the new default**: the interface looks like WhatsApp (dark green) for a WhatsApp account, like Telegram (dark blue) for a Telegram account, and dark for email; it changes when you switch accounts. A "Green (WhatsApp)" theme can also be picked by hand. Everyone is moved to Auto once.
- The ring around the selected account is in its messenger's colour: Telegram blue, WhatsApp green, email black.

## [0.22.1] - 2026-12-16
### Fixed
- The unread badge of a WhatsApp chat shows the engine's counter (survives reloads, follows reading on the phone) instead of counting messages since the page was opened (needs engine 0.13.0).

## [0.22.0] - 2026-12-16
### Added
- **The chat list looks like in WhatsApp and Telegram**: the time of the last message (clock today, "Yesterday", weekday, date), "You:" in front of your own last message, the author name in groups, and a label (🖼️ Photo, 🎤 Voice message, …) for a bare attachment.

### Fixed
- A new message of yours (sent here or from the phone) moves the chat to the top and updates its preview; before only incoming ones did (needs engine 0.12.1).

## [0.21.0] - 2026-12-16
### Added
- **Up / Down arrows pick a message to edit.** With an empty input, Up loads your last text message for editing; Up again goes to the one before, Down goes back toward the newest, and Down past the newest (or Esc) leaves edit mode. Enter saves.
- Editing works in WhatsApp chats of a linked personal number (needs engine 0.12.0; WhatsApp allows it for 15 minutes after sending).

## [0.20.1] - 2026-12-16
### Fixed
- While a file is being sent the conversation shows its name instead of "(empty message)".

## [0.20.0] - 2026-12-16
### Added
- **Send photos, videos, voice notes and files in WhatsApp chats** (needs engine 0.11.0). Attaching a file in a WhatsApp conversation used to fail with "Client not found for this account". Email accounts still cannot send files.

## [0.19.2] - 2026-12-16
### Added
- The account circle at the top shows the linked WhatsApp number's own picture (engine 0.10.2); it is asked for again after a few seconds if the link was still reconnecting.

## [0.19.1] - 2026-12-16
### Fixed
- WhatsApp chat pictures sometimes never showed: the picture could arrive before the chat was in the list and was dropped, and a lookup made while the link was reconnecting was remembered as "no picture" until the page reloaded. Pictures are now announced after the list lands (and again a little later), and an empty answer is retried after a minute.

## [0.19.0] - 2026-12-16
### Added
- **WhatsApp profile pictures.** Chats and groups show their picture in the list and in the header, and people in a group show theirs next to their messages (needs engine 0.10.0). Pictures load in the background after the list, newest chats first; a person's picture appears once they have written something new (older messages learn who wrote them then).

### Fixed
- The "new chat" menu (New Group, New Secret Chat, New Channel) opened at the left edge of the window and was cut off when the sidebar was narrow. It now opens under its button and stays inside the window.

## [0.18.0] - 2026-12-16
### Added
- **WhatsApp photos, videos, voice notes, documents and stickers load** in the conversation, like Telegram media (needs engine 0.9.0). They were shown as the text "[media]" before. Pictures and voice notes load by themselves when they scroll into view; other files on click.

### Fixed
- Group names for WhatsApp come from the engine now (engine 0.9.0 asks WhatsApp for them), so groups no longer show as "Group …1006".

## [0.17.0] - 2026-12-15
### Changed
- **One interface for every account.** WhatsApp and email accounts now live in the same app you already use for Telegram: the same chat list, conversation view, composer, translation and search, with one account circle each (green for WhatsApp, blue for email) next to your Telegram ones. The separate inbox screen of 0.16.0 is gone. Under the hood the app turns provider chats and messages into the Telegram-shaped data the interface already understands, so a new network needs no new screens.
- Incoming WhatsApp messages appear live (server events), and a chat that is not in the list yet is added when its first message arrives. Chats are ordered by the latest message and show it as the preview.
- Adding or removing a WhatsApp or email account in Settings > Messengers updates the account circles when you close Settings; a newly added account opens at once.

### Known limits
- Reply, edit, delete, forward and media for WhatsApp and email accounts are not wired yet (the app says so instead of failing silently); older history loads only the latest page.
- A chat WhatsApp gave no name for shows as "Contact …1234" until the number is linked again (the engine now stores names at linking, see engine 0.8.2).

## [0.16.0] - 2026-12-15
### Added
- **WhatsApp and email accounts show up in the main interface.** They used to exist only inside Settings > Messengers, so a linked number looked like it was missing. Now a speech-bubble circle next to the account circles opens an inbox with one tab per account, the chat list on the left and the conversation on the right (translation to your language, original on a click, sending). With no Telegram account, the app opens straight into this inbox. "Add account" in it opens the network chooser.

## [0.15.1] - 2026-12-15
### Fixed
- **Choose the network when adding an account, everywhere.** With no account yet (first start, the web version) and from the "+" button, the app opened Telegram sign-in at once. It now shows "Which account to add?" first: Telegram (phone or QR), WhatsApp, or Email. WhatsApp and Email open Settings > Messengers; Cancel on the Telegram form returns to the choice. This replaces the small menu of 0.14.2, which only existed behind "+".

## [0.15.0] - 2026-12-15
### Added
- **Resizable chat list.** Drag the right edge of the left panel to change its width (260 px up to 640 px, never so wide that the chat is squeezed under 360 px). Double click or Home resets to 320 px; arrow keys nudge it. The width is remembered on this device. Phones keep the full-width list.

## [0.14.2] - 2026-12-15
### Fixed
- **"Add account" asks which network.** The "+" button next to the account circles went straight to Telegram sign-in. It now opens a short menu: Telegram (phone or QR), WhatsApp, or Email. WhatsApp and Email open Settings > Messengers.

## [0.14.1] - 2026-12-14
### Added
- **Pin and archive chats.** The two context-menu items that did nothing now work: pinned chats stay at the top of the list (with a pin mark), archived chats leave the list and sit behind an "Archived chats" button. Both are kept on this device only, like muted chats and favorites; they are not synced with Telegram's own pins and archive.

## [0.14.0] - 2026-12-14
### Added
- **Email accounts in Settings > Messengers.** Add any IMAP and SMTP mailbox (servers of Gmail, Outlook, Yandex, Mail.ru and iCloud fill in from the address), read its threads, send, and remove it. The same mailboxes are available to Claude Code through vasya-mcp. Not yet tried against a real mail server.

## [0.13.0] - 2026-12-14
### Added
- **Message actions in chats.** Reply (a quote bar over the input), edit your own text message (the input fills with the old text), delete one or many selected messages (with a confirmation), pin. They work in the desktop app and the web build, and over the engine v0.8.0 REST API.
- **vasya-mcp 0.4.0:** tools `edit_message`, `delete_messages`, `pin_message`, `unpin_message` and a `replyToMessageId` argument on `send_message`. They need the new agent-key scopes `messages:edit` and `messages:delete`; existing keys do not get them.

### Changed
- Engine pinned to v0.8.0.

## [0.12.0] - 2026-12-14
### Added
- **vasya-mcp 0.3.0: WhatsApp, email and other messengers for Claude Code.** Five new tools (`list_providers`, `list_provider_accounts`, `list_provider_chats`, `get_provider_messages`, `send_provider_message`) read and send through accounts you already connected, with the same scoped agent keys and per-account allowlist as Telegram. The README now has the `claude mcp add` command.

- **Messengers settings.** A new Settings > Messengers section manages WhatsApp: import a chat export (.txt, read-only), connect the official Business Cloud API, or link a personal number by QR code (unofficial, with a ban warning). Open an account to read its chats, translate incoming messages into a language you type (with the active translation provider; the original is one click away) and send where the account allows it. On desktop it talks to the app's own local API server, which starts on first use; the same accounts are available to Claude Code through vasya-mcp.

### Fixed
- Engine v0.7.1: agent keys with an account allowlist could reach other accounts through the generic provider routes, and could not list providers at all. Both fixed.

## [0.11.0] - 2026-12-14
### Added
- **Several translation providers.** Settings > Translation now keeps a list of providers: OpenRouter, OpenAI-compatible or local servers, and Anthropic's own API. Each has its own model and key (the key is write-only and stays encrypted). Quick-setup buttons fill in OpenRouter, Anthropic and OpenAI; switch the active provider in one click. Settings written by older versions show up as a "Default" provider.
- **Your own originals stay readable.** When a chat translates what you write, the text you typed is remembered on this device and a "Show my original" link on your sent message toggles between it and what was sent. Incoming messages already had "Show original".

### Changed
- Engine updated to vasya-engine v0.7.0 (WhatsApp, email and translation providers live in the same engine).
### Security
- **Hardened the agent/web API after a security review.**
  - *Pagination DoS fixed:* `GET …/messages` and `…/messages/search` now clamp the caller-supplied `limit` (default 50, max 200). Previously an unbounded `?limit=` flowed into `Vec::with_capacity`, so one request could trigger a capacity-overflow panic / OOM.
  - *Path-traversal hardening:* the resolved user id (JWT `sub`) is validated (`[A-Za-z0-9_-]`, ≤128) at the auth choke point before it is ever used as an on-disk path segment for per-user STT/folder state — a crafted `sub` can no longer escape the data dir.
  - *SSE allowlist:* `GET /api/v1/events` now enforces an agent key's per-account allowlist (reject `?account=` outside the list with 403; filter excluded accounts from the unfiltered stream), matching GraphQL subscriptions and the STT handler.
  - *GraphQL DoS guards:* the schema now sets a depth limit (20) and complexity limit (500); previously neither was bounded.
  - *STT language validation:* the transcription `language` (per-request override and persisted setting) is validated (BCP-47-ish `[A-Za-z0-9-]`, ≤16) before being interpolated into the Deepgram request URL, blocking query-parameter injection.
- **Cookie session auth + CSRF (server side, for the web build).** `vasya-server` now also accepts the human session token from an HttpOnly `vasya_token` cookie when no `Authorization` header is present, and enforces a double-submit CSRF token (`x-csrf-token` header must match the `vasya_csrf` cookie) on cookie-authenticated state-changing requests. Bearer/agent-key auth is unchanged (not CSRF-vulnerable). This lets the web build move the JWT out of `localStorage` (cookie issuance + frontend cutover follow). Agent keys never authenticate via cookie.
- **Per-user Telegram credentials + admin-gated global default.** Each user can optionally set their own `api_id`/`api_hash` (`PUT /api/v1/telegram/credentials`; opt-in, stored per user, `api_hash` masked on `GET`, cleared with `DELETE`); logins use the caller's own credentials if set, otherwise the server's global default. The global default is now changeable only by a **server admin** via `PUT /api/v1/admin/telegram/credentials`. Admins are config-sourced only (the embedded desktop owner, or env `VASYA_ADMIN_USERS` in JWT mode) — **never settable via the API**, and **agent keys are never admins** and cannot manage credentials at all (credential/admin routes are human-session-only). The server reads its global credentials from the environment (never baked into the server image).

### Server / infra
- **Speech-to-text over the REST API.** `vasya-server` now exposes voice-message transcription (scope `stt:use`) instead of `501` stubs: `GET/PUT /api/v1/stt/settings` (per-user provider + Deepgram key — the key is write-only, stored masked, never logged or echoed back), `POST /api/v1/stt/transcribe` (raw audio upload *or* `{accountId, chatId, messageId}` to transcribe a voice message already in a chat) and `GET /api/v1/stt/models`. On the headless server the default and only working provider is **cloud Deepgram** (bring-your-own-key); **local Whisper is desktop-only** (its `stt-sidecar` binary is excluded from the server image) so selecting it returns a clear `400` and `GET /stt/models` reports `{available:false}` (200, not 501). The Deepgram call + voice-message fetch now live in `vasya-core::stt`, shared by the desktop app and the server.
- **Finer-grained agent-key scopes.** Destructive operations now have their own scopes instead of being bundled with broad ones: `accounts:delete` (log out / delete an account — was `telegram:login`), `chats:delete` (delete/leave a chat — was `chats:write`) and `messages:forward` (was `messages:send`). `telegram:login` now covers login only and `chats:write` group/channel creation only. `GET /api/v1/agent-keys/scopes` now returns `{scope, description}` objects.
  - **Breaking (pre-1.0):** existing `vk_` keys are **not** auto-granted the new destructive scopes — re-issue any key that needs to delete accounts/chats or forward messages.
- **Per-account allowlist on agent keys.** Pass `accountIds` when creating a key (`POST /api/v1/agent-keys`) to restrict it to specific accounts; a `/accounts/{acc}/…` request that already clears its required scope but targets an account outside the list returns 403 `account not in key allowlist`. Omitted/empty = all the owner's accounts (unchanged). The allowlist is reflected in `GET /api/v1/agent-keys`. The allowlist is also enforced for `POST /api/v1/stt/transcribe` when it targets an account via its JSON body.
- **Storage-mode over REST (no longer a 501 stub).** `GET /api/v1/storage-mode` reports the server's fixed storage mode (`{mode:"server", configurable:false, reason}`) and `PUT /api/v1/storage-mode` returns `400` — the server always persists state server-side, so the desktop-only `local`/`remote` toggle does not apply. (Mirrors the STT "structured response instead of 501" pattern.)

## [0.10.0] - 2026-11-21

### Added

- Sign in to Telegram on desktop or web by scanning a QR code from Telegram's Devices screen. The code refreshes automatically and supports two-step verification.

## [0.9.0] - 2026-09-19

### Added
- Optional automatic translation in each chat, with independent incoming and outgoing target languages.
- Application-wide OpenAI-compatible LLM API URL, model and write-only token settings, supported by desktop IPC and authenticated remote REST.
- Incoming translation with original-text access, bounded background work and cache invalidation when text, language or provider settings change.

### Fixed
- Translation errors preserve outgoing drafts and prevent accidental untranslated sends; translated media captions use the same send path.

### Security
- Store translation API credentials encrypted with the existing master-key provider; never return tokens in settings responses or provider errors.

### Changed
- Use `package.json` as the product-version source; Tauri reads it directly and `npm run version:sync` generates the Cargo mirror checked before frontend builds.

## [0.8.0] - 2026-06-12
### Web
- **Vasyapp now runs in the browser.** The same React UI talks to a remote `vasya-server` over HTTP/SSE instead of the in-process Tauri engine. Self-host it from `backend/deploy/`; connect with your server URL + a JWT (email/password against the backend) or an access token. Builds can pre-fill the API origin via the `VITE_VASYA_API_URL` build var.

### Features
- **Date separators** in the message list — Telegram-style "Today / Yesterday / 10 June" day dividers between messages of different calendar days.
- **Rich link previews** — pages shared in chat render a card (site name, title, description) instead of a bare "Link Preview" placeholder. `vasya-server` now extracts the Telegram `webPage` metadata; the desktop backend still shows the minimal preview (parity pending).

### Server / infra
- **Telegram over a SOCKS5 proxy** — set `TELEGRAM_PROXY_URL` (e.g. `socks5://user:pass@127.0.0.1:1080`) to route MTProto through an egress when the host's own IP has Telegram blocked. Unset = direct connection (unchanged). Enabled via grammers' `proxy` feature in `vasya-core`.

## [0.7.7] - 2026-06-10
### Security
- **Telegram sessions are now encrypted at rest** (ChaCha20-Poly1305). The master key lives in the OS keychain (Keychain / Credential Manager), with a 0600 key-file fallback. Existing plaintext sessions are migrated automatically on first launch and the plaintext file is deleted.
- **Per-user account isolation on the sync backend**: data routes accept a personal JWT and an account is bound to the first user who syncs it; other users get 403. Legacy shared-API-key mode still works unless `REQUIRE_USER_AUTH=true`.
- Rate limiting on backend login/register (per-IP); `JWT_SECRET` fails fast if set but shorter than 32 chars.
- Calls are now behind an off-by-default "Experimental" toggle (VoIP audio is not end-to-end encrypted yet).
- Local Whisper is the default STT provider — no audio leaves the device unless you opt into Deepgram.
- Tightened CSP (`object-src`/`frame-src 'none'`, `base-uri`/`form-action 'self'`).

### Features
- **My QR Code**: share your contact via a `t.me` QR like the native Telegram app (sidebar header → QR icon).
- Backend account sign-in/registration in Settings → Storage (issues the JWT used for synced data).

### Performance
- File sending uses raw IPC (binary body) instead of a JSON number array — ~4× smaller bridge payload.

### Fixes
- Login phone field now formats per country (libphonenumber as-you-type) like the native Telegram apps — e.g. `+998 90 829 55 93` instead of the mis-grouped `+9 989 082 95 59 3`.

## [0.7.6] - 2026-06-10
### Security
- Deepgram API key is no longer embedded in the binary — add your own key in Settings → STT (or use local Whisper)
- Validate transcription file paths (must stay inside app data dir)
- Mask phone numbers in logs; remove stale `.bak`/patch files
- Allowlist URL schemes in rendered messages (`http/https/tg/mailto`) — blocks `javascript:`/`data:`/`file:` links
- Narrow asset protocol scope to the media directory; disable devtools and `withGlobalTauri`

### Performance
- Virtualized chat list and message list (`@tanstack/react-virtual`) — long chats no longer render thousands of DOM nodes
- Chat list updates live on incoming messages: preview, unread badge, chat moves to top
- Fixed re-render hotspots: proper Zustand selectors, rAF-throttled call audio levels, batched avatar updates, memoized translations, stable hotkey handlers
- Autoscroll on new messages only when already near the bottom

### Mobile (iOS/Android)
- The app can no longer be dragged down past the top (document rubber-band) — native `WKWebView` bounce disabled + CSS `overscroll-behavior`
- Pinch/double-tap zoom of the UI is disabled (in-app image viewer zoom still works)
- Media auto-download is viewport-scoped: only photos/stickers/voice actually on screen are fetched; scrolling away cancels queued downloads; tap-to-download jumps the queue

## [0.7.5] - 2026-04-02
### Bug Fixes
- Fix settings page on Android — sidebar and content no longer overlap on mobile
- Settings sections now show one at a time with back navigation on small screens

## [0.7.4] - 2026-04-02
### Bug Fixes
- Fix Android keyboard gap — move keyboard height compensation from input padding to container height
- Chat no longer jumps up with empty space above keyboard on Android

## [0.7.3] - 2026-03-16
### Bug Fixes
- Fix Android keyboard squishing entire app — switch from `resizes-content` to `overlays-content`
- Keyboard now overlays content instead of compressing it; input lifts above keyboard via `--keyboard-height` CSS var
- Auto-scroll messages to bottom when keyboard opens on mobile

## [0.7.2] - 2026-03-15
### Bug Fixes
- Fix Android keyboard pushing content up (visualViewport API + CSS var)
- Fix MessageInput safe-area-inset-bottom being overridden

## [0.7.1] - 2026-03-15
### Improvements
- Landing: replaced two-button language switcher with single toggle button

## [0.7.0] - 2026-03-15
### Features
- Create group chats, channels, and supergroups from sidebar
- New Chat button with dropdown menu (group, channel, secret chat)
- Interface scale slider (50%–200%) with live zoom
- Message text size selector (small / medium / large)
- Notification sound toggle (silent notifications)
- Message preview toggle (hide text in notifications)
- Markdown rendering in merged message groups

### Improvements
- Settings controls fully wired to persistent store
- i18n translations for all new features (en/ru)

## [0.6.0] - 2026-03-15
### Features
- Voice & video calls with E2E encryption (DH key exchange)
- Group calls (create, join, leave, mute)
- Message forwarding with chat picker dialog
- Avatar viewer with photo gallery and navigation
- Native OS notifications (macOS, Windows, Linux)
- Folder context menu (Read All, Mute All, Delete)
- Message context menu & multi-select mode
- Markdown rendering in messages
- Chat sorting: unread first in all folders except "All Chats"

### Improvements
- Fullscreen image viewer with zoom, pan, download
- Message grouping (consecutive messages from same sender)
- Theme-aware styling for all new components
- i18n support for all new features (en/ru)
- Sidebar scroll fix
- Call debug logging

## [0.5.0] - 2026-03-10
### Features
- Message bubbles with Telegram-style design
- Unread badges and folder counters
- Enhanced search with global results
- Media UI improvements

## [0.4.0] - 2026-03-05
### Features
- Telegram forum topics support
- Hotkeys and keyboard navigation
- Media attachments and voice recording
- Call placeholders
