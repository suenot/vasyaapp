import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from '../../i18n';
import type { TranslationKey } from '../../i18n/locales/en';
import type { UserInfo } from '../../types/telegram';
import { messengerApi, type EmailAccount, type Pairing, type WhatsAppAccount, type WhatsAppKind } from '../../services/messengerApi';
import { emailPresetFor } from '../../services/emailPresets';
import { refreshProviderAccounts } from '../../services/providerAccounts';
import { removeAccountFromDevice } from '../../services/accountActions';
import { SERVICES, serviceInfo, serviceName, serviceOf, type ServiceKind } from '../../services/accountServices';
import { useAccountsStore } from '../../store/accountsStore';
import { useAddAccountStore } from '../../store/addAccountStore';
import { ServicePicker } from '../Accounts/ServicePicker';
import './TranslationSettings.css';
import './AccountsSettings.css';

const MAX_EXPORT_BYTES = 8 * 1024 * 1024;
const WHATSAPP_MODES: readonly WhatsAppKind[] = ['import', 'cloud', 'personal'];
/** What the add area shows: the button, the network picker, or one network's own steps. */
type Step = null | 'pick' | Exclude<ServiceKind, 'telegram'> | WhatsAppKind;

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
const keyOf = (prefix: string, kind: string) => (prefix + kind) as TranslationKey;
const isWhatsAppMode = (step: Step): step is WhatsAppKind => step !== null && (WHATSAPP_MODES as readonly string[]).includes(step);
const telegramDetail = (user: UserInfo) => [
  user.phone ? (user.phone.startsWith('+') ? user.phone : '+' + user.phone) : '',
  user.username ? '@' + user.username : '',
].filter(Boolean).join(' · ');

/** One line of the list, whatever the network. */
interface Row {
  id: string;
  kind: ServiceKind;
  name: string;
  detail?: string;
  whatsapp?: WhatsAppAccount;
}

interface Props {
  onClose: () => void;
  /** Open with this network's add form already shown (from the add-account chooser). */
  initialAdd?: ServiceKind;
}

/** Settings > Accounts: every account of every network in one list, with open, add and remove. */
export const AccountsSettings = ({ onClose, initialAdd }: Props) => {
  const { t } = useTranslation();
  const accounts = useAccountsStore((s) => s.accounts);
  const activeAccountId = useAccountsStore((s) => s.activeAccountId);
  // The engine knows more about its accounts than the shared list (WhatsApp kind, pairing, a just-added one).
  // Until it answers, or when it is off, its accounts are shown as the shared list knows them.
  const [whatsapp, setWhatsapp] = useState<WhatsAppAccount[] | null>(null);
  const [email, setEmail] = useState<EmailAccount[] | null>(null);
  const [step, setStep] = useState<Step>(initialAdd && initialAdd !== 'telegram' ? initialAdd : null);
  const [pairingFor, setPairingFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWhatsapp = useCallback(async () => {
    setWhatsapp(await messengerApi<WhatsAppAccount[]>('GET', '/whatsapp/accounts').catch(() => null));
  }, []);
  const loadEmail = useCallback(async () => {
    setEmail(await messengerApi<EmailAccount[]>('GET', '/email/accounts').catch(() => null));
  }, []);
  useEffect(() => { void loadWhatsapp(); void loadEmail(); }, [loadWhatsapp, loadEmail]);
  // Adding or removing an account here changes the account list of the main interface.
  useEffect(() => () => { void refreshProviderAccounts(); }, []);

  const rowsOf = (kind: ServiceKind): Row[] => {
    if (kind === 'whatsapp' && whatsapp) {
      return whatsapp.map((w) => ({ id: w.account_id, kind, name: w.label, detail: t(keyOf('messengers_kind_', w.kind)), whatsapp: w }));
    }
    if (kind === 'email' && email) return email.map((e) => ({ id: e.account_id, kind, name: e.email }));
    return accounts.filter((a) => serviceOf(a) === kind).map((a) => ({
      id: a.id,
      kind,
      name: [a.userInfo.first_name, a.userInfo.last_name].filter(Boolean).join(' '),
      detail: kind === 'telegram' ? telegramDetail(a.userInfo) : undefined,
    }));
  };
  const groups = SERVICES.map((kind) => ({ kind, rows: rowsOf(kind) })).filter((group) => group.rows.length > 0);

  const open = async (row: Row) => {
    if (!useAccountsStore.getState().accounts.some((a) => a.id === row.id)) await refreshProviderAccounts();
    useAccountsStore.getState().setActiveAccount(row.id);
    onClose();
  };

  const remove = async (row: Row) => {
    if (!window.confirm(t(serviceInfo(row.kind).removeConfirmKey, { name: row.name }))) return;
    setBusy(row.id); setError(null);
    try {
      await removeAccountFromDevice({ id: row.id, kind: row.kind });
      if (pairingFor === row.id) setPairingFor(null);
      if (row.kind === 'whatsapp') await loadWhatsapp();
      if (row.kind === 'email') await loadEmail();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(null); }
  };

  const pick = (kind: ServiceKind) => {
    if (kind !== 'telegram') { setStep(kind); return; }
    // Telegram signs in on its own full-screen form; the settings close on the way there.
    useAddAccountStore.getState().setTelegramLogin('settings');
    useAccountsStore.getState().clearActiveAccount();
    onClose();
  };

  return (
    <div className="settings-content accounts-settings">
      <h2>{t('accounts_title')}</h2>
      <p className="translation-description">{t('accounts_description')}</p>
      {error && <div className="translation-error" role="alert"><p>{error}</p></div>}
      {groups.length === 0 && <p className="translation-description">{t('accounts_none')}</p>}

      {groups.map(({ kind, rows }) => (
        <section key={kind} className="accounts-group" data-kind={kind}>
          <h3 className="accounts-subtitle">{serviceName(kind, t)}</h3>
          <ul className="accounts-list">
            {rows.map((row) => {
              const current = row.id === activeAccountId;
              const wa = row.whatsapp;
              return (
                <li key={row.id} className={'accounts-row' + (current ? ' current' : '')} data-kind={kind}>
                  <div className="accounts-row-main">
                    <span className="accounts-avatar" aria-hidden="true">{(row.name.trim().charAt(0) || '?').toUpperCase()}</span>
                    <span className="accounts-text">
                      <strong>{row.name}</strong>
                      {row.detail && <small>{row.detail}</small>}
                    </span>
                    <span className="accounts-actions">
                      {current
                        ? <span className="accounts-current">{t('accounts_current')}</span>
                        : <button type="button" className="translation-button" onClick={() => void open(row)}>{t('accounts_open')}</button>}
                      {wa?.kind === 'personal' && (
                        <button type="button" className="translation-button" aria-expanded={pairingFor === row.id} onClick={() => setPairingFor(pairingFor === row.id ? null : row.id)}>{t('messengers_link_phone')}</button>
                      )}
                      <button type="button" className="translation-button translation-button-subtle" disabled={busy === row.id} onClick={() => void remove(row)}>
                        {busy === row.id && kind === 'telegram' ? t('logging_out') : t(serviceInfo(kind).removeKey)}
                      </button>
                    </span>
                  </div>
                  {wa?.kind === 'cloud' && wa.webhook_path && (
                    <small className="accounts-hint">{t('messengers_webhook')}: <code>{wa.webhook_path}</code></small>
                  )}
                  {pairingFor === row.id && <PairingPanel accountId={row.id} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {step === null && (
        <div className="translation-actions accounts-add">
          <button type="button" className="translation-button translation-button-primary" onClick={() => setStep('pick')}>{t('add_account')}</button>
        </div>
      )}
      {step === 'pick' && (
        <div className="accounts-add">
          <h3 className="accounts-subtitle">{t('add_account_choose')}</h3>
          <ServicePicker onPick={pick} />
          <div className="translation-actions">
            <button type="button" className="translation-button" onClick={() => setStep(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}
      {step === 'whatsapp' && (
        <div className="accounts-add">
          <h3 className="accounts-subtitle">{serviceName('whatsapp', t)}</h3>
          <div className="translation-actions">
            {WHATSAPP_MODES.map((mode) => (
              <button key={mode} type="button" className="translation-button" onClick={() => setStep(mode)}>{t(keyOf('messengers_add_', mode))}</button>
            ))}
            <button type="button" className="translation-button translation-button-subtle" onClick={() => setStep(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}
      {isWhatsAppMode(step) && (
        <AddAccount mode={step} onCancel={() => setStep(null)} onDone={async (created) => {
          setStep(null); await loadWhatsapp();
          if (created?.kind === 'personal') setPairingFor(created.account_id);
        }} />
      )}
      {step === 'email' && (
        <AddEmail onCancel={() => setStep(null)} onDone={async () => { setStep(null); await loadEmail(); }} />
      )}
    </div>
  );
};

const AddAccount = ({ mode, onCancel, onDone }: { mode: WhatsAppKind; onCancel: () => void; onDone: (created: WhatsAppAccount | null) => Promise<void> }) => {
  const { t } = useTranslation();
  const [label, setLabel] = useState('');
  const [me, setMe] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [phoneId, setPhoneId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [risk, setRisk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null); setBusy(true);
    try {
      let created: WhatsAppAccount;
      if (mode === 'import') {
        if (!file) throw new Error(t('messengers_pick_file'));
        if (file.size > MAX_EXPORT_BYTES) throw new Error(t('messengers_file_too_big'));
        const text = await file.text();
        created = await messengerApi<WhatsAppAccount>('POST', '/whatsapp/accounts', { kind: 'import', label: label.trim() || 'WhatsApp', me: me.trim() || undefined });
        try {
          await messengerApi('POST', '/whatsapp/accounts/' + created.account_id + '/import', { text, filename: file.name, utc_offset_minutes: -new Date().getTimezoneOffset() });
        } catch (cause) {
          await messengerApi('DELETE', '/whatsapp/accounts/' + created.account_id).catch(() => undefined);
          throw cause;
        }
      } else if (mode === 'cloud') {
        created = await messengerApi<WhatsAppAccount>('POST', '/whatsapp/accounts', {
          kind: 'cloud', label: label.trim() || 'WhatsApp Business', phone_number_id: phoneId.trim(),
          access_token: accessToken.trim(), app_secret: appSecret.trim(), verify_token: verifyToken.trim(),
        });
      } else {
        created = await messengerApi<WhatsAppAccount>('POST', '/whatsapp/accounts', { kind: 'personal', label: label.trim() || 'WhatsApp', accept_tos_risk: risk });
      }
      await onDone(created);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="accounts-add">
      <h3 className="accounts-subtitle">{t(keyOf('messengers_add_', mode))}</h3>
      {mode === 'import' && <p className="translation-description">{t('messengers_import_help')}</p>}
      {mode === 'cloud' && <p className="translation-description">{t('messengers_cloud_help')}</p>}
      {mode === 'personal' && <p className="translation-error" role="note">{t('messengers_personal_warning')}</p>}
      <fieldset className="translation-fields" disabled={busy}>
        <label className="translation-field"><span>{t('translation_profile_name')}</span>
          <input value={label} maxLength={60} autoComplete="off" onChange={(e) => setLabel(e.target.value)} /></label>
        {mode === 'import' && <>
          <label className="translation-field"><span>{t('messengers_your_name')}</span>
            <input value={me} maxLength={80} autoComplete="off" onChange={(e) => setMe(e.target.value)} />
            <small>{t('messengers_your_name_help')}</small></label>
          <label className="translation-field"><span>{t('messengers_export_file')}</span>
            <input type="file" accept=".txt,text/plain" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        </>}
        {mode === 'cloud' && <>
          <label className="translation-field"><span>{t('wa_phone_number_id')}</span><input value={phoneId} autoComplete="off" required onChange={(e) => setPhoneId(e.target.value)} /></label>
          <label className="translation-field"><span>{t('wa_access_token')}</span><input type="password" value={accessToken} autoComplete="new-password" required onChange={(e) => setAccessToken(e.target.value)} /></label>
          <label className="translation-field"><span>{t('wa_app_secret')}</span><input type="password" value={appSecret} autoComplete="new-password" required onChange={(e) => setAppSecret(e.target.value)} /></label>
          <label className="translation-field"><span>{t('wa_verify_token')}</span><input value={verifyToken} autoComplete="off" required onChange={(e) => setVerifyToken(e.target.value)} /></label>
        </>}
        {mode === 'personal' && (
          <label className="accounts-check"><input type="checkbox" checked={risk} onChange={(e) => setRisk(e.target.checked)} /> {t('messengers_personal_accept')}</label>
        )}
        <div className="translation-actions">
          <button type="submit" className="translation-button translation-button-primary" disabled={busy || (mode === 'personal' && !risk)}>{busy ? t('translation_saving') : t('save')}</button>
          <button type="button" className="translation-button" onClick={onCancel}>{t('messengers_cancel')}</button>
        </div>
      </fieldset>
      {error && <div className="translation-error" role="alert"><p>{error}</p></div>}
    </form>
  );
};

const PairingPanel = ({ accountId }: { accountId: string }) => {
  const { t } = useTranslation();
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try { const next = await messengerApi<Pairing>('GET', '/whatsapp/accounts/' + accountId + '/pairing'); if (alive) { setPairing(next); setError(null); } }
      catch (cause) { if (alive) setError(errorText(cause)); }
    };
    void tick();
    const timer = window.setInterval(() => { void tick(); }, 2500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [accountId]);
  return (
    <div className="accounts-pairing" role="status">
      {error && <p className="translation-error">{error}</p>}
      {pairing?.state === 'connected' && <p>{t('messengers_connected')}</p>}
      {pairing?.state === 'logged_out' && <p className="translation-error">{t('messengers_logged_out')}</p>}
      {pairing?.qr && <>
        <div className="login-qr-code"><QRCodeSVG value={pairing.qr} size={220} level="M" marginSize={2} /></div>
        <p className="translation-description">{t('messengers_scan_help')}</p>
      </>}
      {!pairing && !error && <p>{t('loading')}</p>}
    </div>
  );
};

const AddEmail = ({ onCancel, onDone }: { onCancel: () => void; onDone: (created: EmailAccount) => Promise<void> }) => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState('993');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Servers and ports of well-known providers follow the address; a server field the person edited is left alone.
  const [serversEdited, setServersEdited] = useState(false);
  const preset = emailPresetFor(email);
  const domain = email.includes('@') ? email.split('@').pop()!.trim().toLowerCase() : '';
  const onEmail = (value: string) => {
    setEmail(value);
    if (serversEdited) return;
    // Proton is only reachable through its local Bridge, which the engine does not allow yet: nothing to fill.
    const found = emailPresetFor(value);
    if (found?.notes?.includes('proton_bridge')) { setImapHost(''); setSmtpHost(''); return; }
    setImapHost(found?.imap ?? ''); setImapPort(String(found?.imapPort ?? 993));
    setSmtpHost(found?.smtp ?? ''); setSmtpPort(String(found?.smtpPort ?? 465));
  };
  const editServer = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { setServersEdited(true); set(e.target.value); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null); setBusy(true);
    try {
      const created = await messengerApi<EmailAccount>('POST', '/email/accounts', {
        email: email.trim(), imap_host: imapHost.trim(), imap_port: Number(imapPort), smtp_host: smtpHost.trim(),
        smtp_port: Number(smtpPort), username: username.trim() || email.trim(), password,
      });
      setPassword('');
      await onDone(created);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="accounts-add">
      <h3 className="accounts-subtitle">{t('messengers_email_add')}</h3>
      <p className="translation-description">{t('messengers_email_help')}</p>
      <p className="translation-description">{t('messengers_email_note')}</p>
      <fieldset className="translation-fields" disabled={busy}>
        <label className="translation-field"><span>{t('messengers_email_address')}</span>
          <input type="email" value={email} required autoComplete="off" onChange={(e) => onEmail(e.target.value)} />
          {preset && <small>{t('email_preset_found')}{preset.notes?.map((n) => ' ' + t(('email_note_' + n) as TranslationKey)).join('')}</small>}
          {!preset && domain.includes('.') && <small>{t('email_preset_unknown')}</small>}</label>
        <label className="translation-field"><span>{t('messengers_email_username')}</span>
          <input value={username} autoComplete="off" placeholder={email} onChange={(e) => setUsername(e.target.value)} /></label>
        <label className="translation-field"><span>{t('messengers_email_password')}</span>
          <input type="password" value={password} required autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
          <small>{t('messengers_email_password_help')}</small></label>
        <label className="translation-field"><span>IMAP</span>
          <input value={imapHost} required autoComplete="off" placeholder={domain ? 'imap.' + domain : 'imap.example.com'} onChange={editServer(setImapHost)} />
          <input type="number" min={1} max={65535} value={imapPort} required aria-label="IMAP port" onChange={editServer(setImapPort)} /></label>
        <label className="translation-field"><span>SMTP</span>
          <input value={smtpHost} required autoComplete="off" placeholder={domain ? 'smtp.' + domain : 'smtp.example.com'} onChange={editServer(setSmtpHost)} />
          <input type="number" min={1} max={65535} value={smtpPort} required aria-label="SMTP port" onChange={editServer(setSmtpPort)} /></label>
        <div className="translation-actions">
          <button type="submit" className="translation-button translation-button-primary" disabled={busy}>{busy ? t('translation_saving') : t('save')}</button>
          <button type="button" className="translation-button" onClick={onCancel}>{t('messengers_cancel')}</button>
        </div>
      </fieldset>
      {error && <div className="translation-error" role="alert"><p>{error}</p></div>}
    </form>
  );
};
