import { useTranslation } from '../../i18n';
import { useMessengerAccounts } from '../../hooks/useMessengerAccounts';
import { useMessengersViewStore } from '../../store/messengersViewStore';
import { AddAccountChooser } from '../Auth/AddAccountChooser';
import { MessengersView } from './MessengersView';
import './MessengersView.css';

interface Props {
  /** The chooser's Telegram option: go on to the Telegram sign-in form. */
  onTelegramSignIn: () => void;
  /** Leads back to the Telegram layout; omitted when no Telegram account is signed in. */
  onBackToTelegram?: () => void;
  /** Leaves the add-account chooser for the previous Telegram account. */
  onCancel?: () => void;
}

/** What the app shows when the Telegram layout does not: the WhatsApp/email inbox, or the add-account chooser. */
export const MessengersHost = ({ onTelegramSignIn, onBackToTelegram, onCancel }: Props) => {
  const { t } = useTranslation();
  const { accounts, reload } = useMessengerAccounts();
  const adding = useMessengersViewStore((s) => s.adding);
  const setAdding = useMessengersViewStore((s) => s.setAdding);

  if (accounts === null) {
    return <div className="messengers-view"><p role="status" className="translation-description messengers-empty">{t('loading')}</p></div>;
  }
  if (accounts.length === 0 || adding) {
    const cancel = adding || onCancel ? () => { setAdding(false); onCancel?.(); } : undefined;
    return (
      <AddAccountChooser
        onTelegram={onTelegramSignIn}
        onCancel={cancel}
        onMessengersClosed={() => { void reload().then(() => setAdding(false)); }}
      />
    );
  }
  return <MessengersView accounts={accounts} reload={reload} onAdd={() => setAdding(true)} onTelegram={onBackToTelegram} />;
};
