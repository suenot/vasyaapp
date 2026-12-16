# 1.0.0 parity checklist (React 0.29 to SolidJS 2)

Every screen and action of 0.29.1 must work the same in 1.0.0, with the same markup classes and CSS. Tick an item when the Solid version passes it in the web build (Camoufox against the local vasya-server) and, for desktop-only items, in `bun run tauri dev`.

## Start and accounts

- [ ] Language picker on first start (32 languages, RTL for ar/fa/he/ur)
- [ ] Server connect screen (web): URL and token, saved in `vasya-server-config`
- [ ] Add-account chooser: Telegram, email, WhatsApp
- [ ] Telegram login: phone, code, 2FA password, back
- [ ] Telegram QR login (poll every 2 s), back to phone
- [ ] Reload restores the open account, never the add screen (0.29.1 fix)
- [ ] Account switcher: switch, avatar, context menu, log out, add account
- [ ] Provider accounts (email, WhatsApp) sync from the server

## Chat list

- [ ] List from cache at start, then live updates
- [ ] Chat row: avatar, title, last message, sender, time, unread badge, muted, forum mark, selection box
- [ ] Virtual scroll over 1600+ chats
- [ ] Filters: All, Contacts, Favorites, folder tabs; unread count on tabs
- [ ] Folder tab context menu: read all, mute all, delete folder; wheel scroll of tabs
- [ ] Folder tabs reorder by drag (settings)
- [ ] Chat context menu: mute, favorite, folders, leave and delete
- [ ] Bulk select and bulk leave (bar and dialog)
- [ ] Search: chats, global search, messages in all chats, "show more", jump to a message
- [ ] Forum topics list, back to topics
- [ ] New chat menu: group, channel, secret chat, contact picker
- [ ] Sidebar resizer (pointer and keyboard)
- [ ] Mark as read on open

## Messages

- [ ] Message list: virtual list, date separators, sender names and colors, avatars, grouping, merged albums
- [ ] Load older pages on scroll up, keep the scroll anchor
- [ ] Jump to a message from search; scroll to bottom
- [ ] Context menu: reply, edit, copy text, pin, forward, select, delete, reactions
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

- [ ] Title, status, avatar; search in chat (toggle from hotkey), next/prev result
- [ ] Mute, leave and delete
- [ ] Chat info panel
- [ ] Per-chat translation settings

## Settings

- [ ] Account settings sections: theme (system, light, dark), folders (create, reorder), chat types, hotkeys, STT model download (desktop), storage mode (desktop), remote mode toggle, local API token copy, log out
- [ ] Accounts settings: email and WhatsApp accounts, status poll every 2.5 s
- [ ] Profile settings: name, bio, save; my QR code
- [ ] Translation settings: presets, profiles
- [ ] API settings (server URL and token)
- [ ] Version in the settings sidebar footer, server version in the web build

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
- [ ] System theme follow
- [ ] Error boundary screen
- [ ] Connection status and reconnect
- [ ] Mute store, download store, composer drafts persist
- [ ] Embedded mode (Tauri) and remote mode (HTTP) both work
