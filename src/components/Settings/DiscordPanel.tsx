import { createEffect, createSignal, For, Show } from 'solid-js';
import { t } from '../../i18n';
import { messengerApi, type DiscordAccount, type DiscordWaiting, type MessengerChat } from '../../services/messengerApi';
import { gatewayNeedsAction, gatewayStatusKey, reasonKey, toggleWatched } from '../../services/discord';
import './TranslationSettings.css';
import './AccountsSettings.css';

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
const SHORT = 240;
const short = (text: string) => (text.length > SHORT ? text.slice(0, SHORT) + '…' : text);

/** Settings > Accounts > Add account > Discord: a bot's token. */
export const AddDiscord = (props: { onCancel: () => void; onDone: (created: DiscordAccount) => Promise<void> }) => {
  const [token, setToken] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null); setBusy(true);
    try {
      const created = await messengerApi<DiscordAccount>('POST', '/discord/accounts', { token: token().trim() });
      setToken('');
      await props.onDone(created);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} class="accounts-add">
      <h3 class="accounts-subtitle">{t('messengers_discord_add')}</h3>
      <p class="translation-description">{t('messengers_discord_help')}</p>
      <fieldset class="translation-fields" disabled={busy()}>
        <label class="translation-field"><span>{t('messengers_discord_token')}</span>
          <input type="password" value={token()} required autocomplete="new-password" spellcheck={false} onInput={(e) => setToken(e.currentTarget.value)} /></label>
        <div class="translation-actions">
          <button type="submit" class="translation-button translation-button-primary" disabled={busy() || !token().trim()}>{busy() ? t('translation_saving') : t('save')}</button>
          <button type="button" class="translation-button" onClick={() => props.onCancel()}>{t('messengers_cancel')}</button>
        </div>
      </fieldset>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </form>
  );
};

/** What one bot is doing: its connection, the messages that wait for an answer, and the channels it watches for questions. */
export const DiscordPanel = (props: { accountId: string }) => {
  const [account, setAccount] = createSignal<DiscordAccount | null>(null);
  const [waiting, setWaiting] = createSignal<DiscordWaiting[] | null>(null);
  const [channels, setChannels] = createSignal<MessengerChat[]>([]);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => props.accountId, (accountId) => {
    let alive = true;
    const base = '/providers/discord/accounts/' + encodeURIComponent(accountId);
    const tick = async () => {
      try {
        const [list, inbox] = await Promise.all([
          messengerApi<DiscordAccount[]>('GET', '/discord/accounts'),
          messengerApi<DiscordWaiting[]>('GET', base + '/inbox?limit=50'),
        ]);
        if (!alive) return;
        setAccount(list.find((a) => a.account_id === accountId) ?? null);
        setWaiting(inbox);
        setError(null);
      } catch (cause) { if (alive) setError(errorText(cause)); }
    };
    void tick();
    messengerApi<MessengerChat[]>('GET', base + '/chats?limit=500').then((list) => { if (alive) setChannels(list); }, () => undefined);
    const timer = window.setInterval(() => { void tick(); }, 10_000);
    return () => { alive = false; window.clearInterval(timer); };
  });

  // Only server channels can be watched: a DM already counts as waiting.
  const watchable = () => channels().filter((c) => c.title.includes(' · #'));

  const toggle = async (channel: string, on: boolean) => {
    const current = account();
    if (!current) return;
    setSaving(true); setError(null);
    try {
      const next = await messengerApi<DiscordAccount>('PUT', '/discord/accounts/' + encodeURIComponent(props.accountId) + '/watch', {
        channels: toggleWatched(current.watch, channel, on),
      });
      setAccount(next);
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  };

  return (
    <div class="discord-panel" role="status">
      <Show when={error()}>{(message) => <p class="translation-error">{message()}</p>}</Show>
      <Show when={account()}>
        {(current) => (
          <p class={gatewayNeedsAction(current().gateway) ? 'translation-error' : 'translation-description'}>{t(gatewayStatusKey(current().gateway))}</p>
        )}
      </Show>
      <h4 class="accounts-subtitle">{t('discord_panel')}</h4>
      <Show when={waiting()} fallback={<p>{t('loading')}</p>}>
        {(list) => (
          <Show when={list().length > 0} fallback={<p class="translation-description">{t('discord_inbox_empty')}</p>}>
            <ul class="discord-waiting">
              <For each={list()} keyed={(item) => item.message_id}>
                {(item) => (
                  <li>
                    <strong>{item().author}</strong>
                    <small>{t(reasonKey(item().reason))} · {new Date(item().timestamp * 1000).toLocaleString()}</small>
                    <p>{short(item().text)}</p>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        )}
      </Show>
      <Show when={watchable().length > 0 && account()}>
        <h4 class="accounts-subtitle">{t('discord_watch_title')}</h4>
        <p class="translation-description">{t('discord_watch_help')}</p>
        <div class="discord-watch">
          <For each={watchable()} keyed={(chat) => chat.id}>
            {(chat) => (
              <label class="accounts-check">
                <input
                  type="checkbox"
                  disabled={saving()}
                  checked={account()?.watch.includes(chat().id) ?? false}
                  onChange={(e) => void toggle(chat().id, e.currentTarget.checked)}
                />
                {chat().title}
              </label>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};
