import { createSignal, Show } from 'solid-js';
import { t } from '../../i18n';
import { accountsPath, automationParams } from '../../services/automation';
import { messengerApi } from '../../services/messengerApi';
import { AUTOMATION_NETWORKS, type AutomationKind } from '../../transport/automationNetworks';
import './TranslationSettings.css';
import './AccountsSettings.css';

/** Settings > Accounts > Add account > a network of automationNetworks.ts: opens the sign-in window; the new row in the list then shows its status. */
export const AddAutomationAccount = (props: { kind: AutomationKind; onCancel: () => void; onDone: () => Promise<void> }) => {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const signIn = async () => {
    setError(null); setBusy(true);
    try {
      await messengerApi('POST', accountsPath(props.kind));
      await props.onDone();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } finally { setBusy(false); }
  };

  return (
    <div class="accounts-add">
      <h3 class="accounts-subtitle">{t('automation_add', automationParams(props.kind))}</h3>
      <p class="translation-error" role="note">{t('automation_warning', automationParams(props.kind))}</p>
      <p class="translation-description">{t('automation_help', automationParams(props.kind))}</p>
      <Show when={AUTOMATION_NETWORKS[props.kind].noteKey}>{(key) => <p class="translation-description">{t(key())}</p>}</Show>
      <div class="translation-actions">
        <button type="button" class="translation-button translation-button-primary" disabled={busy()} onClick={() => void signIn()}>{t('login_sign_in')}</button>
        <button type="button" class="translation-button" onClick={() => props.onCancel()}>{t('messengers_cancel')}</button>
      </div>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </div>
  );
};
