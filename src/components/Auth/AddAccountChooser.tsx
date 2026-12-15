import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { AccountSettings } from '../Settings/AccountSettings';
import './LoginForm.css';
import './AddAccountChooser.css';

interface Props {
  onTelegram: () => void;
  onCancel?: () => void;
  /** Called when the Settings > Messengers overlay is closed, so the caller can reload accounts. */
  onMessengersClosed?: () => void;
}

/** First step of adding an account: which network. Telegram goes on to the sign-in form;
 * WhatsApp and Email are set up in Settings > Messengers. */
export const AddAccountChooser = ({ onTelegram, onCancel, onMessengersClosed }: Props) => {
  const { t } = useTranslation();
  const [messengers, setMessengers] = useState(false);

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo-container">
          <img src="/vasyapp.svg" alt="Vasyapp Logo" className="login-logo" />
        </div>
        <h1 className="login-title">Vasyapp</h1>
        <p className="login-subtitle">{t('add_account_choose')}</p>
        <div className="add-account-options">
          <button type="button" className="add-account-option" onClick={onTelegram}>
            <strong>Telegram</strong>
            <small>{t('add_account_telegram_hint')}</small>
          </button>
          <button type="button" className="add-account-option" onClick={() => setMessengers(true)}>
            <strong>WhatsApp</strong>
            <small>{t('add_account_whatsapp_hint')}</small>
          </button>
          <button type="button" className="add-account-option" onClick={() => setMessengers(true)}>
            <strong>{t('messengers_email_title')}</strong>
            <small>{t('add_account_email_hint')}</small>
          </button>
        </div>
        {onCancel && (
          <button type="button" className="login-button-secondary" onClick={onCancel}>{t('cancel')}</button>
        )}
      </div>
      {messengers && <AccountSettings initialSection="messengers" onClose={() => { setMessengers(false); onMessengersClosed?.(); }} />}
    </div>
  );
};
