import { createEffect, createSignal, For, Show } from 'solid-js';
import { t } from '../../i18n';
import { messengerApi, type EmailAccount, type GoogleSignInState, type MailAppAccount } from '../../services/messengerApi';
import './TranslationSettings.css';
import './AccountsSettings.css';

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/** Opens a page in the browser. It is a link click because the desktop app hands only those over to the system. */
const openInBrowser = (url: string) => {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.append(link);
  link.click();
  link.remove();
};

/** Mailboxes already set up in macOS Mail. They are listed on request: the first time macOS asks the person to allow it. */
export const MailAppAccounts = (props: { onAdded: () => Promise<void> }) => {
  const [accounts, setAccounts] = createSignal<MailAppAccount[] | null>(null);
  const [busy, setBusy] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const run = async (what: string, work: () => Promise<void>) => {
    setBusy(what); setError(null);
    try { await work(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(null); }
  };
  const show = () => run('list', async () => {
    const found = await messengerApi<MailAppAccount[]>('GET', '/email/mail-app/accounts');
    setAccounts(found);
  });
  const add = (id: string) => run(id, async () => {
    await messengerApi<EmailAccount>('POST', '/email/mail-app/accounts', { id });
    setAccounts((list) => list && list.map((a) => (a.id === id ? { ...a, connected: true } : a)));
    await props.onAdded();
  });

  return (
    <section class="accounts-row email-way" data-kind="email">
      <div class="accounts-row-main">
        <span class="accounts-text">
          <strong>Apple Mail</strong>
          <small>{t('email_mail_app_help')}</small>
        </span>
        <Show when={!accounts()}>
          <span class="accounts-actions">
            <button type="button" class="translation-button" disabled={busy() !== null} onClick={() => void show()}>{busy() ? t('loading') : t('email_mail_app_show')}</button>
          </span>
        </Show>
      </div>
      <Show when={accounts()?.length === 0}><p class="accounts-hint">{t('email_mail_app_none')}</p></Show>
      <Show when={accounts()?.length}>
        <ul class="email-way-list">
          <For each={accounts() ?? []} keyed={(a) => a.id}>
            {(account) => (
              <li>
                <span class="accounts-text">
                  <strong>{account().email}</strong>
                  <Show when={account().name && account().name !== account().email}><small>{account().name}</small></Show>
                </span>
                <span class="accounts-actions">
                  <Show when={!account().connected} fallback={<small>{t('email_added')}</small>}>
                    <button type="button" class="translation-button" disabled={busy() !== null} aria-label={t('rail_add') + ' ' + account().email} onClick={() => void add(account().id)}>{busy() === account().id ? t('loading') : t('rail_add')}</button>
                  </Show>
                </span>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </section>
  );
};

/** Gmail through Google's own page in the browser; the answer is polled from the engine. */
export const GoogleSignIn = (props: { onDone: (created: EmailAccount) => Promise<void> }) => {
  const [page, setPage] = createSignal<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const start = async () => {
    setError(null); setBusy(true);
    try {
      const next = await messengerApi<{ id: string; url: string }>('POST', '/email/google/sign-in');
      setPage(next);
      openInBrowser(next.url);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  };

  createEffect(page, (current) => {
    if (!current) return;
    let alive = true;
    const tick = async () => {
      try {
        const state = await messengerApi<GoogleSignInState>('GET', '/email/google/sign-in/' + encodeURIComponent(current.id));
        if (!alive || state.status === 'waiting') return;
        alive = false;
        setPage(null);
        if (state.status === 'failed') setError(state.error);
        else await props.onDone({ account_id: state.account_id, email: state.email, via: 'google' });
      } catch (cause) {
        if (!alive) return;
        setPage(null); setError(errorText(cause));
      }
    };
    const timer = window.setInterval(() => { void tick(); }, 1500);
    return () => { alive = false; window.clearInterval(timer); };
  });

  return (
    <section class="accounts-row email-way" data-kind="email">
      <div class="accounts-row-main">
        <span class="accounts-text">
          <strong>Gmail</strong>
          <small role="status">{page() ? t('email_google_waiting') : t('email_google_help')}</small>
        </span>
        <span class="accounts-actions">
          <Show
            when={page()}
            fallback={<button type="button" class="translation-button" disabled={busy()} onClick={() => void start()}>{t('email_google')}</button>}
          >
            {(current) => <a class="translation-button" href={current().url} target="_blank" rel="noopener noreferrer">{t('email_google_open')}</a>}
          </Show>
        </span>
      </div>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </section>
  );
};
