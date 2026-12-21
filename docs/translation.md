# Translation

VasyaApp translates chats with a language model you choose, using your own key. Nothing is translated until you turn it on for a chat or ask for one message.

## Providers

Settings > Translation keeps a list of providers, one of them active:

- **OpenAI-compatible:** OpenAI, OpenRouter, or a local server. The app calls `{base URL}/chat/completions` with a bearer token. Local servers may use a loopback `http://` address; remote ones must use HTTPS.
- **Anthropic:** the Messages API, `{base URL}/v1/messages` with `x-api-key`.

Each provider has its own name, base URL, model and key. Quick-setup buttons fill in OpenRouter, Anthropic and OpenAI. The key is write-only: settings show whether one is set, never its value; a blank key field keeps the saved key, the clear action removes it. Settings from older versions show up as a provider named "Default".

Where keys live: on the desktop, encrypted with the app's session master key; in remote mode (web), per signed-in user on your vasya-server, which also makes the calls to the provider. Keys never go into the browser's localStorage.

## In a chat

Open chat info to set either direction, per chat and account:

- **Incoming:** the language you want to read. Incoming text is translated when shown; the original stays one click away, and a failed translation never hides it.
- **Outgoing:** the language the contact should receive. You write as usual; the text and attachment captions are translated before sending. If translation fails, nothing is sent and your draft stays.

Both are off by default. They are preferences of this app on this connection, not Telegram or WhatsApp settings.

Also:

- **One message:** right-click a message, "Translate to …": your app language, English or the contact's language. The contact's language is guessed from the country code of their number, so it is offered only when the number is known: from the chat itself, or written in the title of a chat or group ("Cargo Kyiv | +380…").
- **Pick the language when sending:** hold Enter or the send button for 1.5 s.

Turning translation on sends message text to your provider. Model translations can be wrong, names and terms especially; the original is always kept. Voice transcription is a separate feature (Settings > STT).

## API

Remote clients signed in as a person use:

| Method and path | What |
|---|---|
| `GET /api/v1/translation/settings` | Active provider and the list: `{kind, base_url, model, api_key_set, active, profiles[]}` |
| `PUT /api/v1/translation/settings` | Update the active provider: `{base_url, model, api_key?}` (omit `api_key` to keep it, `""` to clear it) |
| `GET /api/v1/translation/presets` | Quick-setup presets |
| `POST /api/v1/translation/profiles` | Add a provider: `{name, kind, base_url, model, api_key?}` |
| `PUT`, `DELETE /api/v1/translation/profiles/{id}` | Change or remove one |
| `POST /api/v1/translation/profiles/{id}/activate` | Make it active |
| `POST /api/v1/translation/translate` | `{text, targetLanguage}` -> `{text}` |

The desktop app has the matching commands `get_translation_settings`, `set_translation_settings` and `translate_text`. Requests to the provider have bounded input and output sizes, concurrency and timeouts; errors never include keys or raw provider responses. Agents (vasya-mcp) always get original text: translation is for people only.

## Checks

- `bun test --conditions=browser ./scripts`: includes `translation-runtime.test.mjs` (failures, stale results, provider changes, draft revisions, deduplication, queue and cache bounds).
- `bun run build`: TypeScript and the production build.
- Provider routes and encrypted settings are tested in vasya-engine (`cargo test`).
