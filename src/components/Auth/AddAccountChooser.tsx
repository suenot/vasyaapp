import { useState } from 'react';
import { useTranslation } from '../../i18n';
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
export const AddAccountChooser = ({ onTelegram, onCancel, onAccountsClosed }: Props) => {
  const { t } = useTranslation();
  const [adding, setAdding] = useState<ServiceKind | null>(null);

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo-container">
          <img src="/vasyapp.svg" alt="Vasyapp Logo" className="login-logo" />
        </div>
        <h1 className="login-title">Vasyapp</h1>
        <p className="login-subtitle">{t('add_account_choose')}</p>
        <ServicePicker onPick={(kind) => (kind === 'telegram' ? onTelegram() : setAdding(kind))} />
        {onCancel && (
          <button type="button" className="login-button-secondary" onClick={onCancel}>{t('cancel')}</button>
        )}
      </div>
      {adding && <AccountSettings initialSection="accounts" initialAdd={adding} onClose={() => { setAdding(null); onAccountsClosed?.(); }} />}
    </div>
  );
};
