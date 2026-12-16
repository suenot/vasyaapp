import { createSignal, Show } from 'solid-js';
import { t } from '../../i18n';
import { AccountSettings } from '../Settings/AccountSettings';
import { ServicePicker } from '../Accounts/ServicePicker';
import type { ServiceKind } from '../../services/accountServices';
import './LoginForm.css';

interface Props {
  onTelegram: () => void;
  onCancel?: () => void;
  /** Called when the Settings > Accounts overlay is closed, so the caller can reload accounts. */
  onAccountsClosed?: () => void;
}

/** First step of adding an account: which network. Telegram goes on to the sign-in form;
 * the other networks open Settings > Accounts at their own form. */
export const AddAccountChooser = (props: Props) => {
  const [adding, setAdding] = createSignal<ServiceKind | null>(null);

  return (
    <div class="login-container">
      <div class="login-card">
        <div class="login-logo-container">
          <img src="/vasyapp.svg" alt="Vasyapp Logo" class="login-logo" />
        </div>
        <h1 class="login-title">Vasyapp</h1>
        <p class="login-subtitle">{t('add_account_choose')}</p>
        <ServicePicker onPick={(kind) => (kind === 'telegram' ? props.onTelegram() : setAdding(kind))} />
        <Show when={props.onCancel}>
          <button type="button" class="login-button-secondary" onClick={() => props.onCancel?.()}>{t('cancel')}</button>
        </Show>
      </div>
      <Show when={adding()}>
        {(kind) => (
          <AccountSettings
            initialSection="accounts"
            initialAdd={kind()}
            onClose={() => { setAdding(null); props.onAccountsClosed?.(); }}
          />
        )}
      </Show>
    </div>
  );
};
