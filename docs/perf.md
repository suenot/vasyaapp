# Performance: 1.0.0

Measured 2026-12-17 on 1.0.0-alpha.2 (SolidJS 2, local copy and change feed). Compare with the React 0.29.1 numbers in [perf-baseline.md](perf-baseline.md).

## Setup

- Production build (`bun run build`) served by `vite preview` with `/api` and its WebSocket proxied to the local `vasya-server` (vasya-engine 0.14.0 branch build, 127.0.0.1:8790).
- Same account as the baseline: Telegram, 1611 chats.
- Browser: Camoufox headless (Firefox), 1400x900 viewport, Apple Silicon MacBook.
- Probes: `scripts/perf/sync-probe.py` (start, open, reopen, local copy size) and `scripts/perf/reconnect-probe.py` (dropped socket, scroll). Both read the token from `VASYA_TOKEN` and print timings only.

## Results against the budgets

| Budget | Result | Baseline (0.29.1) | Status |
|---|---|---|---|
| Chat list visible no later than 100 ms after start (warm) | 77 ms, 20 rows on the first frame, read from IndexedDB with the localStorage list cleared | 60 to 460 ms, needs the localStorage list | met |
| Cached chat open no longer than 50 ms | 11 to 48 ms (6 opens: 46, 13, 39 first time; 29, 11, 48 after a reload) | 7 to 732 ms, median 236 ms | met |
| Reconnect without reloading the whole list | socket dropped by the page: new subscription after 1.01 s with `since=2033` and the epoch; no chat list request | full list reload | met |
| Scroll at 60 fps | chat list and message list: 120 fps of 120 Hz, p95 frame 9.3 ms, slowest 19.5 ms, no frame over 25 ms | not measured | met |
| Own sent message visible in the same frame | not measured: the probe does not send from the owner's real account | | open |

Cold start (empty IndexedDB, empty localStorage list): first row after 98 to 128 ms when the server has its chat store, 505 ms in one run right after the socket opened.

### Re-run on vasya-engine 0.14.3

Same build and account, server rebuilt from its local store (0.14.1 fills a fresh store from the change feed; 0.14.3 fixes mark as read in supergroups, which the probe showed as a 502 on every open). Three runs:

| Measure | Result |
|---|---|
| Cold start, first row | 99, 101 ms (one run right after a server restart: 1788 ms) |
| Warm start, first row | 80, 87, 80 ms |
| Chat open | 48 and 60, 54 and 13, 49 and 9 ms |
| Reopen after reload | 50 and 9, 33 and 23, 53 and 6 ms |
| Failed API calls | none after 0.14.3 |

The probe now records every failed `/api` response with its status and error text, ids masked, so a failure that the app only logs as `Error` shows its cause.

## Local copy

After one start and three opened chats: 1611 chats and 305 messages in IndexedDB, cursor at seq 2033 with the server's epoch. Each chat keeps its newest 200 messages.

## Bundle

| Asset | Raw | gzip | 0.29.1 |
|---|---|---|---|
| main JS (`index-*.js`) | 669 KB | 189 KB | 788 KB, 217 KB |
| main CSS (`index-*.css`) | 107 KB | 18 KB | 109 KB, 18 KB |
| `dist/` total | 1.8 MB | 33 assets | 1.9 MB |

## Still to measure

- Send to paint, with a test account instead of the owner's.
- 10k cached messages: the budget names it; the run above had 305.
- The desktop app (Tauri, embedded engine) once the engine pin moves to 0.14.0.
