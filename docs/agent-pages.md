# Agent pages

The agent in the dock (vasya-agent 0.4.0 and newer) can add pages to the left rail: dashboards, task lists, what waits for your answer, charts. A page sits in the rail like an account, in a folder or loose, and you can drag it anywhere. Clicking it shows the page in place of the chat list and the chat; clicking an account or a chat button goes back to the chats. The address of a page is `/p/<id>`.

## How a page gets there

A page is one HTML file, `~/.vasya-agent/pages/<id>.html` (id: lowercase latin letters, digits and dashes, up to 40 chars). The agent writes it with the `vasya-ui` tool `page_write` or edits the file directly. vasya-agent watches the folder and sends the page list over the dock's event stream, so an open page changes the moment the file does. The new version loads behind the shown one and replaces it at the same scroll position. A small time stamp in the corner glows for a moment when the page changes.

The app reads the list once at start (`GET /api/v1/pages`) and keeps the event stream open while there are pages, even when the dock was never opened. An older vasya-agent without pages answers 404, and the rail shows no pages.

## What a page can say about itself

```html
<title>Avanroad</title>
<meta name="vasya:icon" content="🚚">            <!-- the rail tile: an emoji or 1-2 letters -->
<meta name="vasya:group" content="<accountId>">  <!-- the rail folder holding this account, or a folder name -->
```

A page goes into the folder its group names when it first shows up, and again only when the group changes. After that a move you make stays.

## What a page can use

The page runs in a sandboxed frame with its own opaque origin: scripts and chart libraries from a CDN work, but the page cannot read the app, its storage or its token. Links open in a new tab.

- Theme: CSS variables `--bg`, `--surface`, `--surface-2`, `--text`, `--muted`, `--faint`, `--accent`, `--border`, `--good`, `--warn`, `--bad`, `--font`, taken from the app's theme.
- Classes: `.grid` (cards in columns), `.card`, `.kpi` with `.label`, `.badge` (`.good`, `.warn`, `.bad`), `.btn` (`.primary`), `.muted`, `.faint`, `.row`, `ul.list`, and styled tables.
- Opening a chat: an element with `data-open-chat` and `data-account="<accountId>"` plus `data-chat="<Telegram chat id>"` or `data-provider-chat="<WhatsApp or email chat id>"`, or `vasya.open({accountId, chatId})` from a script.

The code: `src/agent/pages.ts` (the list and the open page), `src/agent/pageDoc.ts` (the theme, base styles and bridge put into a page), `src/components/Pages/PageView.tsx` (the frame), `placePages` in `src/store/railLayout.ts` (folders), `src/store/railSync.ts` (the rail is kept on the server, so a page has the same place in every browser).
