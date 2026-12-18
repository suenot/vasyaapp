# Extensions

An instance of the client can add its own features without a fork. At startup the client reads an
optional list of extensions from its own origin and gives each one three places on screen. With no
list, the client behaves exactly as before.

## Contract

1. The client fetches `/extensions/index.json` from the origin it was served from:

   ```json
   [{ "name": "example", "entry": "/extensions/example/index.js" }]
   ```

   A missing file (404), a file that is not a JSON array, or a network error means no extensions, with
   no message. An entry needs a `name` and an `entry` that is an absolute path on the same origin
   (`/...`); other entries are skipped with a `console.warn`.

2. Each `entry` is loaded with a dynamic `import()`. An extension that fails to load is logged with
   `console.warn` and skipped; the others still load.

3. The module's default export:

   ```ts
   type SlotName = 'chat-info' | 'chat-header' | 'chat-banner';

   interface ExtensionContext {
     readonly accountId: string;
     readonly channel: 'telegram' | 'whatsapp' | 'email' | string;
     readonly chatId: number;          // the client's numeric chat id
     readonly chatType?: string;       // 'user', 'group', 'channel', ...
     readonly title: string;
     readonly rawChatId: string | null; // provider's own id (WhatsApp JID, email thread); null for Telegram
     readonly phone: string | null;     // contact's phone digits when the chat names it
   }

   interface SlotHandle {
     update?(ctx: ExtensionContext): void;
     destroy?(): void;
   }

   interface Slot {
     mount(el: HTMLElement, ctx: ExtensionContext): void | (() => void) | SlotHandle;
   }

   export default {
     name?: string,
     slots?: { 'chat-info'?: Slot; 'chat-header'?: Slot; 'chat-banner'?: Slot },
   };
   ```

   The same types live in `src/extensions/types.ts`.

## Slots

| Slot | Where | Wrapper classes |
|---|---|---|
| `chat-info` | A section at the bottom of the chat info panel | `ext-slot ext-slot-chat-info` |
| `chat-header` | A small inline area next to the contact's phone in the chat header | `ext-slot ext-slot-chat-header` |
| `chat-banner` | A full-width row under the chat header, above the messages | `ext-slot ext-slot-chat-banner` |

Each extension gets its own `div.ext-slot-item` inside the wrapper. The wrapper is rendered only when
at least one extension has that slot.

Banner or header: `chat-header` holds one short line (a badge, a status word) and is clipped by the
fixed-height header. Anything longer, several lines or a card goes into `chat-banner`: it is a row
of its own between the header and the messages, as wide as the chat, with the header's padding, a
bottom border and no fixed height. It grows with its content up to 40% of the window height and
scrolls past that. The messages move down to make room. While every `ext-slot-item` in it is empty,
the banner is hidden and takes no space. Structure:

```html
<header class="content-header">...</header>
<div class="ext-slot ext-slot-chat-banner">
  <div class="ext-slot-item" data-extension="example"><!-- your DOM --></div>
</div>
<div class="messages-area">...</div>
```

Lifetime of a slot:

- `mount(el, ctx)` runs once when the slot appears. Render plain DOM into `el`; no framework is
  provided or required.
- `update(ctx)` runs when the open chat (or what the client knows about it, such as the phone)
  changes while the slot stays on screen. `ctx` is a new frozen object each time.
- `destroy()`, or the function returned by `mount`, runs once when the slot leaves the screen
  (the panel closes, the account switches). Remove listeners and timers there.

Anything an extension throws is caught and logged with `console.warn`; it never breaks the client.

## Example

`/extensions/example/index.js`:

```js
export default {
  name: 'example',
  slots: {
    'chat-info': {
      mount(el, ctx) {
        const box = document.createElement('div');
        box.className = 'chat-info-section';
        el.append(box);
        const render = (c) => { box.textContent = `${c.channel}: ${c.phone ?? c.rawChatId ?? c.chatId}`; };
        render(ctx);
        return { update: render, destroy: () => box.remove() };
      },
    },
  },
};
```

The extension may reuse the client's CSS classes (`chat-info-section`, `chat-info-row`) to look native.

## Serving extensions from an instance

The client must load the extension from its own origin. Put a static folder next to the built client:

```
dist/
  index.html
  extensions/
    index.json
    example/index.js
```

Any static server or reverse proxy that serves the client can serve this folder too. Keep the folder
outside the client's build output in your instance repository and copy it in at deploy, so a client
update does not remove it. The server must answer `index.json` with JSON (or 404); an SPA fallback
that returns `index.html` for unknown paths is also read as "no extensions".

## Security

An extension runs in the page with the full privileges of the client. It can read everything the
client shows, call the engine API with the owner's session, and read the tokens kept in
`localStorage`. Only the owner's own, reviewed code belongs in `/extensions/`. Never load a third-party
script there, never point an entry at another origin (the client refuses that), and serve the folder
from the same trusted host as the client.
