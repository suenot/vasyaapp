import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n';
import type { MessengerAccountRef } from '../../hooks/useMessengerAccounts';
import { AccountSettings } from '../Settings/AccountSettings';
import { Reader } from '../Settings/MessengersSettings';
import './MessengersView.css';

interface Props {
  accounts: MessengerAccountRef[];
  reload: () => Promise<void>;
  onAdd: () => void;
  /** Present when a Telegram account is signed in: leads back to the Telegram layout. */
  onTelegram?: () => void;
}

const providerName = (a: MessengerAccountRef) => (a.provider === 'whatsapp' ? 'WhatsApp' : 'Email');

/** Inbox for the non-Telegram accounts: account tabs on top, chat list and conversation below. */
export const MessengersView = ({ accounts, reload, onAdd, onTelegram }: Props) => {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    if (!accounts.some((a) => a.account_id === selected)) setSelected(accounts[0]?.account_id ?? null);
  }, [accounts, selected]);

  const current = accounts.find((a) => a.account_id === selected) ?? null;

  return (
    <div className="messengers-view">
      <header className="messengers-view-bar">
        {onTelegram && <button type="button" className="translation-button" onClick={onTelegram}>{t('messengers_to_telegram')}</button>}
        <div className="messengers-view-tabs" role="tablist">
          {accounts.map((a) => (
            <button
              key={a.provider + a.account_id}
              type="button"
              role="tab"
              aria-selected={a.account_id === selected}
              className={a.account_id === selected ? 'active' : undefined}
              onClick={() => setSelected(a.account_id)}
            >
              <strong>{a.label}</strong>
              <small>{providerName(a)}</small>
            </button>
          ))}
        </div>
        <button type="button" className="translation-button" onClick={() => setSettings(true)}>{t('messengers_view_settings')}</button>
        <button type="button" className="translation-button translation-button-primary" onClick={onAdd}>{t('add_account')}</button>
      </header>
      <main className="messengers-view-body">
        {current ? (
          <Reader key={current.provider + current.account_id} account={current} provider={current.provider} split />
        ) : (
          <p className="translation-description messengers-empty">{t('messengers_none_any')}</p>
        )}
      </main>
      {settings && <AccountSettings initialSection="messengers" onClose={() => { setSettings(false); void reload(); }} />}
    </div>
  );
};
