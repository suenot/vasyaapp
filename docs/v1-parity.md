# 1.0.0 parity checklist (React 0.29 to SolidJS 2)

Every screen and action of 0.29.1 must work the same in 1.0.0, with the same markup classes and CSS. Tick an item when the Solid version passes it in the web build (Camoufox against the local vasya-server) and, for desktop-only items, in `bun run tauri dev`.

How it is checked: `scripts/parity/parity.py` runs the same steps on the React 0.29.1 build and the Solid build (same account, same 1400x900 viewport). For each step it saves a screenshot and the count of every `tag.class` pair in the DOM, and `scripts/parity/compare.py` prints the differences. Counts that change between runs (unread badges while messages arrive, images that have not loaded yet) are noise; everything else must match. A note in brackets marks an item where the screen matches but the action itself was not run (it would send, delete or leave something on a real account).

## Start and accounts

- [ ] Language picker on first start (32 languages, RTL for ar/fa/he/ur) (Arabic RTL layout matches)
- [ ] Server connect screen (web): URL and token, saved in `vasya-server-config`
- [ ] Add-account chooser: Telegram, email, WhatsApp
- [ ] Telegram login: phone, code, 2FA password, back
- [ ] Telegram QR login (poll every 2 s), back to phone
- [x] Reload restores the open account, never the add screen (0.29.1 fix)
- [ ] Account switcher: switch, avatar, context menu, log out, add account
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
- [ ] Forum topics list, back to topics
- [ ] New chat menu: group, channel, secret chat, contact picker
- [ ] Sidebar resizer (pointer and keyboard)
- [ ] Mark as read on open

## Messages

- [x] Message list: virtual list, date separators, sender names and colors, avatars, grouping, merged albums
- [ ] Load older pages on scroll up, keep the scroll anchor
- [ ] Jump to a message from search; scroll to bottom
- [ ] Context menu: reply, edit, copy text, pin, forward, select, delete, reactions (menu matches; actions not run)
- [ ] Selection mode: copy, forward, delete
- [ ] Forward dialog
- [ ] Markdown rendering and the raw/markdown toggle; long message expand
- [ ] Translated text under a message (translation runtime)
- [ ] Media: photos, video, documents, stickers; download queue
- [ ] Image viewer: zoom, pan, wheel, double click, download, Esc
- [ ] Avatar viewer with user photos
- [ ] Voice message: play, seek, duration, transcribe (STT)
- [ ] Live updates: new, edited, deleted messages

## Composer

- [ ] Send text (Enter, Shift+Enter newline), optimistic message with status, then confirm or fail
- [ ] Edit last message (Up arrow), edit navigation
- [ ] Reply bar
- [ ] Draft per chat
- [ ] Attachments: photo, document, camera capture, paste, drag and drop
- [ ] Voice recorder: record, cancel, send (ogg/opus)
- [ ] Autoresize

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

- [ ] focus_search, search_in_chat, close_search
- [ ] next_chat, prev_chat, next_chat_tab, prev_chat_tab, next_unread_chat, prev_unread_chat
- [ ] close_chat, close_panel, open_settings, mute_chat
- [ ] folder_1 to folder_9
- [ ] scroll_page_up, scroll_page_down, scroll_to_top, scroll_to_bottom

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
