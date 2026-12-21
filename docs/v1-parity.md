# 1.0.0 parity checklist (React 0.29 to SolidJS 2)

Every screen and action of 0.29.1 must work the same in 1.0.0, with the same markup classes and CSS. Tick an item when the Solid version passes it in the web build (Camoufox against the local vasya-server) and, for desktop-only items, in `bun run tauri dev`.

How it is checked: `scripts/parity/parity.py` runs the same steps on the React 0.29.1 build and the Solid build (same account, same 1400x900 viewport). For each step it saves a screenshot and the count of every `tag.class` pair in the DOM, and `scripts/parity/compare.py` prints the differences. Counts that change between runs (unread badges while messages arrive, images that have not loaded yet) are noise; everything else must match. A note in brackets marks an item where the screen matches but the action itself was not run (it would send, delete or leave something on a real account).

`scripts/parity/functional.py` drives the actions themselves on the Solid build (24 checks: hotkeys, settings, theme, resizer, in-chat search, history paging, reply, selection, forward, composer, viewers, forum, login screens, account switch). It never sends, edits, deletes, forwards or submits a login form, and it prints every non-GET request it saw: a run makes only `chats/load` and `chats/{id}/read`.

Changes over 0.29.1 found by these runs (the same code had the same bugs in React):
- Escape closes only the top layer: a viewer, dialog, menu, the in-chat search or the edit bar no longer also closes the open chat.
- Escape in the sidebar search drops focus, so the next hotkeys work.
- Enter in the in-chat search keeps the highlight: the first jump's timer no longer clears the next one.
- The composer grows with its text up to 200 px.
- The notification permission request waits for a real gesture (Firefox ignored it on modifier keys).

Solid regression found and fixed: the forward dialog was empty when the sync feed was on (it read the old chat cache).

## Desktop (Tauri) data path

The desktop window keeps the 0.29 data path: Tauri commands, avatars and media saved as local files. The engine is pinned to v0.14.3, and the local API toggle serves the v0.14 server with the chat cache and the change feed. Running the window's chat list on the change feed over Tauri IPC is planned after 1.0. Cached chat rows do not have local avatar files yet, so switching now would replace chat photos with letters.

## Start and accounts

- [x] Language picker on first start (32 languages, RTL for ar/fa/he/ur) (Arabic RTL layout matches; Arabic sets rtl and English sets it back)
- [x] Server connect screen (web): URL and token, saved in `vasya-server-config`
- [x] Add-account chooser: Telegram, email, WhatsApp
- [ ] Telegram login: phone, code, 2FA password, back (form renders, Back works; no code requested)
- [ ] Telegram QR login (poll every 2 s), back to phone
- [x] Reload restores the open account, never the add screen (0.29.1 fix)
- [ ] Account switcher: switch, avatar, context menu, log out, add account (switch and add account work; log out not run)
- [ ] Provider accounts (email, WhatsApp) sync from the server

## Chat list

- [ ] List from cache at start, then live updates
- [x] Chat row: avatar, title, last message, sender, time, unread badge, muted, forum mark, selection box
- [x] Virtual scroll over 1600+ chats: rows at the same offsets as React (67 px steps)
- [x] Filters: All, Contacts, Favorites, folder tabs; unread count on tabs
- [ ] Folder tab context menu: read all, mute all, delete folder; wheel scroll of tabs (menu matches; actions not run)
- [ ] Folder tabs reorder by drag (settings)
- [ ] Chat context menu: mute, favorite, folders, leave and delete (menu matches; actions not run)
- [ ] Bulk select and bulk leave (bar and dialog) (bar matches; leave not run)
- [ ] Search: chats, global search, messages in all chats, "show more", jump to a message (chat search matches)
- [x] Forum topics list, back to topics
- [ ] New chat menu: group, channel, secret chat, contact picker
- [x] Sidebar resizer (pointer and keyboard)
- [x] Mark as read on open

## Messages

- [x] Message list: virtual list, date separators, sender names and colors, avatars, grouping, merged albums
- [x] Load older pages on scroll up, keep the scroll anchor
- [x] Jump to a message from search; scroll to bottom
- [ ] Context menu: reply, edit, copy text, pin, forward, select, delete, reactions (menu matches; actions not run)
- [ ] Selection mode: copy, forward, delete (enter, add a message, Esc work; actions not run)
- [x] Forward dialog (lists chats, filter, close; nothing forwarded)
- [ ] Markdown rendering and the raw/markdown toggle; long message expand
- [ ] Translated text under a message (translation runtime)
- [ ] Media: photos, video, documents, stickers; download queue
- [ ] Image viewer: zoom, pan, wheel, double click, download, Esc (opens from a photo, Esc closes only the viewer)
- [ ] Avatar viewer with user photos (the web build loads Telegram chat pictures from the server since 1.18.1; the viewer itself is not checked there yet)
- [ ] Voice message: play, seek, duration, transcribe (STT)
- [ ] Live updates: new, edited, deleted messages

## Composer

- [ ] Send text (Enter, Shift+Enter newline), optimistic message with status, then confirm or fail
- [x] Edit last message (Up arrow), edit navigation (loaded and cancelled; nothing saved)
- [x] Reply bar
- [x] Draft per chat
- [ ] Attachments: photo, document, camera capture, paste, drag and drop
- [ ] Voice recorder: record, cancel, send (ogg/opus)
- [x] Autoresize (new in 1.0: the React composer stayed one line high)

## Chat header and panels

- [x] Title, status, avatar; search in chat (toggle from hotkey), next/prev result
- [ ] Mute, leave and delete (header menu matches; actions not run)
- [x] Chat info panel
- [ ] Per-chat translation settings

## Settings

- [ ] Account settings sections: theme (system, light, dark), folders (create, reorder), chat types, hotkeys, STT model download (desktop), storage mode (desktop), remote mode toggle, local API token copy, log out (web: all 12 sections pixel-identical to React; desktop items not run)
- [ ] Accounts settings: email and WhatsApp accounts, status poll every 2.5 s
- [ ] Profile settings: name, bio, save; my QR code
- [ ] Translation settings: presets, profiles
- [ ] API settings (server URL and token)
- [x] Version in the settings sidebar footer, server version in the web build

## Hotkeys

- [x] focus_search, search_in_chat, close_search
- [ ] next_chat, prev_chat, next_chat_tab, prev_chat_tab, next_unread_chat, prev_unread_chat (next_chat and prev_chat work)
- [x] close_chat, close_panel, open_settings, mute_chat
- [x] folder_1 to folder_9
- [ ] scroll_page_up, scroll_page_down, scroll_to_top, scroll_to_bottom (scroll_to_bottom works; the page keys have no handler in 0.29.1 either)

## Calls (desktop)

- [ ] Incoming call dialog, outgoing call screen
- [ ] In-call screen: mute, hang up
- [ ] Video call screen
- [ ] Group call screen: participants, mute

## System

- [ ] Notifications (desktop and web)
- [x] System theme follow: light and dark match
- [ ] Error boundary screen
- [ ] Connection status and reconnect
- [ ] Mute store, download store, composer drafts persist
- [ ] Embedded mode (Tauri) and remote mode (HTTP) both work
