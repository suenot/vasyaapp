# Performance baseline: React 0.29.1

Measured 2026-12-17 before the SolidJS 2 rewrite (1.0.0), so the new version can be compared with the same probes.

## Setup

- Web build of vasyaapp 0.29.1 served by the local `vasya-web` agent (127.0.0.1:8791), talking to the local `vasya-server` (vasya-engine 0.13.4, 127.0.0.1:8790).
- Telegram account with 1611 chats; a second (WhatsApp) account present.
- Browser: Camoufox headless (Firefox), 1400x900 viewport, on an Apple Silicon MacBook.
- Probes: `scripts/perf/api-probe.sh` (curl) and `scripts/perf/ui-probe.py` (Camoufox). Both read the token from `VASYA_TOKEN` and print timings only.

## API (vasya-server)

| Request | Time | Notes |
|---|---|---|
| `GET /accounts/{acc}/chats`, first call after a server start | 4.2 s | in-memory cache is empty: the server walks dialogs |
| same, cached | 4 ms | 1611 chats, 414 KB JSON |
| `GET /accounts/{acc}/chats?source=live` | 29.5 s | full `iter_dialogs` over MTProto |
| `GET /accounts/{acc}/chats/{id}/messages?limit=50` | 0.21 to 2.28 s | every call goes to Telegram |
| same chat again | 0.18 to 0.81 s | no message cache on the server |

## UI (web build)

| Metric | Run 1 | Run 2 | Notes |
|---|---|---|---|
| Cold start to first chat row (empty local cache) | 902 ms | 198 ms | depends on the server chat cache |
| Warm start (reload, chats in localStorage) | 460 ms | 60 ms | |
| Chat open: click to first message | 145, 253, 489, 219, 259 ms | 493, 61, 9, 732, 11 ms | median 236 ms; a skeleton shows meanwhile |
| Chat reopen (same chats again) | 340, 306, 272, 7, 218 ms | 242, 389, 29, 542, 8 ms | median 257 ms: reopening is not faster |

Chat open is timed from the click to the first new `.message-content` node, so the skeleton does not count.

## Bundle

| Asset | Raw | gzip |
|---|---|---|
| main JS (`index-*.js`) | 788 KB | 217 KB |
| main CSS (`index-*.css`) | 109 KB | 18 KB |
| `dist/` total | 1.9 MB | 33 assets, locales are lazy chunks |

## What this shows

1. Messages are never cached. Neither the server nor the client keeps them, so opening a chat a second time costs the same Telegram round trip (0.2 to 0.8 s).
2. After a server restart, the chat list waits for a dialog walk (4 s cached path, 30 s live).
3. The warm start is already fast when the chat list is in localStorage. The client has no delta sync, so after a reconnect it reloads the whole list.

## Budgets for 1.0.0

Warm start with 1000 chats and 10k cached messages:

- chat list visible no later than 100 ms after start;
- cached chat open no longer than 50 ms;
- your own sent message visible in the same frame;
- reconnect without reloading the whole list;
- 60 fps scroll.

Results go to `docs/perf.md`.
