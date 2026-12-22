import { createSignal, Show } from 'solid-js';
import { t } from '../../i18n';
import { messengerApi } from '../../services/messengerApi';
import './TranslationSettings.css';
import './AccountsSettings.css';

/** Settings > Accounts > Add account > LinkedIn: opens the sign-in window; the new row in the list then shows its status. */
export const AddLinkedIn = (props: { onCancel: () => void; onDone: () => Promise<void> }) => {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const signIn = async () => {
    setError(null); setBusy(true);
    try {
      await messengerApi('POST', '/linkedin/accounts');
      await props.onDone();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } finally { setBusy(false); }
  };

  return (
    <div class="accounts-add">
      <h3 class="accounts-subtitle">{t('messengers_linkedin_add')}</h3>
      <p class="translation-error" role="note">{t('messengers_linkedin_warning')}</p>
      <p class="translation-description">{t('messengers_linkedin_help')}</p>
      <div class="translation-actions">
        <button type="button" class="translation-button translation-button-primary" disabled={busy()} onClick={() => void signIn()}>{t('login_sign_in')}</button>
        <button type="button" class="translation-button" onClick={() => props.onCancel()}>{t('messengers_cancel')}</button>
      </div>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </div>
  );
};
