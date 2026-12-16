import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from '../../i18n';
import type { TranslationKey } from '../../i18n/locales/en';
import { getTransport } from '../../transport';
import { messengerApi, type EmailAccount, type MessengerChat, type MessengerMessage, type Pairing, type WhatsAppAccount, type WhatsAppKind } from '../../services/messengerApi';
import { RowsSkeleton } from '../common/Skeleton';
import { emailPresetFor } from '../../services/emailPresets';
import { refreshProviderAccounts } from '../../services/providerAccounts';
import './TranslationSettings.css';
import './MessengersSettings.css';

const MAX_EXPORT_BYTES = 8 * 1024 * 1024;
type AddMode = null | WhatsAppKind;

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
const keyOf = (prefix: string, kind: string) => (prefix + kind) as TranslationKey;

export const MessengersSettings = () => {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<WhatsAppAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<AddMode>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pairingFor, setPairingFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setAccounts(await messengerApi<WhatsAppAccount[]>('GET', '/whatsapp/accounts')); setError(null); }
    catch (cause) { setAccounts([]); setError(errorText(cause)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Linking or removing an account here changes the account list of the main interface.
  useEffect(() => () => { void refreshProviderAccounts(); }, []);

  const remove = async (account: WhatsAppAccount) => {
    if (!window.confirm(t('messengers_remove_confirm'))) return;
    try { await messengerApi('DELETE', '/whatsapp/accounts/' + account.account_id); if (open === account.account_id) setOpen(null); await load(); }
    catch (cause) { setError(errorText(cause)); }
  };

  return (
    <div className="settings-content messengers-settings">
      <h2>{t('messengers_title')}</h2>
      <p className="translation-description">{t('messengers_description')}</p>
      {error && <div className="translation-error" role="alert"><p>{error}</p></div>}

      <h3 className="messengers-subtitle">WhatsApp</h3>
      {accounts === null && <RowsSkeleton rows={2} />}
      {accounts?.length === 0 && !error && <p className="translation-description">{t('messengers_none')}</p>}
      <ul className="messengers-accounts">
        {accounts?.map((account) => (
          <li key={account.account_id} className="messengers-account">
            <div className="messengers-account-main">
              <strong>{account.label}</strong>
              <span className="messengers-kind">{t(keyOf('messengers_kind_', account.kind))}</span>
            </div>
            <div className="translation-actions">
              <button type="button" className="translation-button" onClick={() => setOpen(open === account.account_id ? null : account.account_id)}>
                {open === account.account_id ? t('messengers_close') : t('messengers_open')}
              </button>
              {account.kind === 'personal' && (
                <button type="button" className="translation-button" onClick={() => setPairingFor(pairingFor === account.account_id ? null : account.account_id)}>{t('messengers_link_phone')}</button>
              )}
              <button type="button" className="translation-button translation-button-subtle" onClick={() => void remove(account)}>{t('messengers_remove')}</button>
            </div>
            {account.kind === 'cloud' && account.webhook_path && (
              <small className="messengers-hint">{t('messengers_webhook')}: <code>{account.webhook_path}</code></small>
            )}
            {pairingFor === account.account_id && <PairingPanel accountId={account.account_id} />}
            {open === account.account_id && <Reader account={account} />}
          </li>
        ))}
      </ul>

      {adding === null ? (
        <div className="translation-actions">
          <button type="button" className="translation-button translation-button-primary" onClick={() => setAdding('import')}>{t('messengers_add_import')}</button>
          <button type="button" className="translation-button" onClick={() => setAdding('cloud')}>{t('messengers_add_cloud')}</button>
          <button type="button" className="translation-button" onClick={() => setAdding('personal')}>{t('messengers_add_personal')}</button>
        </div>
      ) : (
        <AddAccount mode={adding} onCancel={() => setAdding(null)} onDone={async (created) => {
          setAdding(null); await load();
          if (created?.kind === 'personal') setPairingFor(created.account_id);
          if (created?.kind === 'import') setOpen(created.account_id);
        }} />
      )}
      <EmailSection />
      <p className="translation-description messengers-footnote">{t('messengers_email_note')}</p>
    </div>
  );
};

const AddAccount = ({ mode, onCancel, onDone }: { mode: Exclude<AddMode, null>; onCancel: () => void; onDone: (created: WhatsAppAccount | null) => Promise<void> }) => {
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
    <form onSubmit={submit} className="messengers-add">
      <h3 className="messengers-subtitle">{t(keyOf('messengers_add_', mode))}</h3>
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
          <label className="messengers-check"><input type="checkbox" checked={risk} onChange={(e) => setRisk(e.target.checked)} /> {t('messengers_personal_accept')}</label>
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
    <div className="messengers-pairing" role="status">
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

const EmailSection = () => {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<EmailAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setAccounts(await messengerApi<EmailAccount[]>('GET', '/email/accounts')); setError(null); }
    catch (cause) { setAccounts([]); setError(errorText(cause)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const remove = async (account: EmailAccount) => {
    if (!window.confirm(t('messengers_email_remove_confirm'))) return;
    try { await messengerApi('DELETE', '/email/accounts/' + account.account_id); if (open === account.account_id) setOpen(null); await load(); }
    catch (cause) { setError(errorText(cause)); }
  };

  return (
    <>
      <h3 className="messengers-subtitle">{t('messengers_email_title')}</h3>
      {error && <div className="translation-error" role="alert"><p>{error}</p></div>}
      {accounts === null && <RowsSkeleton rows={2} />}
      {accounts?.length === 0 && !error && <p className="translation-description">{t('messengers_email_none')}</p>}
      <ul className="messengers-accounts">
        {accounts?.map((account) => (
          <li key={account.account_id} className="messengers-account">
            <div className="messengers-account-main"><strong>{account.email}</strong></div>
            <div className="translation-actions">
              <button type="button" className="translation-button" onClick={() => setOpen(open === account.account_id ? null : account.account_id)}>
                {open === account.account_id ? t('messengers_close') : t('messengers_open')}
              </button>
              <button type="button" className="translation-button translation-button-subtle" onClick={() => void remove(account)}>{t('messengers_remove')}</button>
            </div>
            {open === account.account_id && <Reader account={account} provider="email" canSend />}
          </li>
        ))}
      </ul>
      {adding ? (
        <AddEmail onCancel={() => setAdding(false)} onDone={async (created) => { setAdding(false); await load(); setOpen(created.account_id); }} />
      ) : (
        <div className="translation-actions">
          <button type="button" className="translation-button" onClick={() => setAdding(true)}>{t('messengers_email_add')}</button>
        </div>
      )}
    </>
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
    <form onSubmit={submit} className="messengers-add">
      <h3 className="messengers-subtitle">{t('messengers_email_add')}</h3>
      <p className="translation-description">{t('messengers_email_help')}</p>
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

const Reader = ({ account, provider = 'whatsapp', canSend: canSendProp }: { account: { account_id: string; kind?: WhatsAppKind }; provider?: 'whatsapp' | 'email'; canSend?: boolean }) => {
  const { t } = useTranslation();
  const [chats, setChats] = useState<MessengerChat[] | null>(null);
  const [chat, setChat] = useState<MessengerChat | null>(null);
  const [messages, setMessages] = useState<MessengerMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState('');
  const [translated, setTranslated] = useState<Record<string, string | undefined>>({});
  const [showOriginal, setShowOriginal] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const generation = useRef(0);
  const base = '/providers/' + provider + '/accounts/' + account.account_id + '/chats';
  const canSend = canSendProp ?? account.kind !== 'import';

  useEffect(() => {
    let alive = true;
    messengerApi<MessengerChat[]>('GET', base + '?limit=200').then((list) => { if (alive) setChats(list); }).catch((cause) => { if (alive) { setChats([]); setError(errorText(cause)); } });
    return () => { alive = false; };
  }, [base]);

  const openChat = useCallback(async (next: MessengerChat) => {
    setChat(next); setMessages([]); setTranslated({}); setShowOriginal({}); setError(null);
    try {
      const list = await messengerApi<MessengerMessage[]>('GET', base + '/' + encodeURIComponent(next.id) + '/messages?limit=100');
      setMessages([...list].reverse());
    } catch (cause) { setError(errorText(cause)); }
  }, [base]);

  useEffect(() => { setTranslated({}); setShowOriginal({}); }, [target]);

  // Translate incoming messages into the chosen language, one at a time, with the app's active provider.
  useEffect(() => {
    const run = ++generation.current;
    const language = target.trim();
    if (!language) return;
    const pending = messages.filter((m) => !m.outgoing && m.text.trim() && translated[m.id] === undefined);
    (async () => {
      for (const message of pending) {
        if (run !== generation.current) return;
        try {
          const response = await getTransport().call<{ text: string }>('translate_text', { text: message.text, targetLanguage: language });
          if (run === generation.current) setTranslated((current) => ({ ...current, [message.id]: response.text }));
        } catch (cause) {
          if (run === generation.current) setError(errorText(cause));
          return;
        }
      }
    })();
  }, [messages, target]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!chat || !draft.trim()) return;
    setSending(true); setError(null);
    try {
      const sent = await messengerApi<MessengerMessage>('POST', base + '/' + encodeURIComponent(chat.id) + '/messages', { text: draft.trim() });
      setMessages((current) => [...current, sent]); setDraft('');
    } catch (cause) { setError(errorText(cause)); } finally { setSending(false); }
  };

  return (
    <div className="messengers-reader">
      {error && <div className="translation-error" role="alert"><p>{error}</p></div>}
      {!chat && (chats === null ? <RowsSkeleton rows={5} avatar={false} /> : chats.length === 0 ? <p className="translation-description">{t('messengers_no_chats')}</p> : (
        <ul className="messengers-chats">
          {chats.map((c) => <li key={c.id}><button type="button" onClick={() => void openChat(c)}>{c.title}</button></li>)}
        </ul>
      ))}
      {chat && <>
        <div className="messengers-reader-bar">
          <button type="button" className="translation-button" onClick={() => { setChat(null); setMessages([]); }}>{t('messengers_back')}</button>
          <strong>{chat.title}</strong>
          <input className="messengers-target" value={target} placeholder={t('messengers_translate_to')} aria-label={t('messengers_translate_to')} maxLength={40} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <div className="messengers-messages">
          {messages.map((m) => {
            const mine = m.outgoing === true;
            const result = translated[m.id];
            const original = showOriginal[m.id];
            return (
              <div key={m.id} className={'messengers-message ' + (mine ? 'mine' : 'theirs')}>
                {!mine && m.sender && <span className="messengers-sender">{m.sender}</span>}
                <div>{result && !original ? result : m.text}</div>
                <small>{new Date(m.timestamp * 1000).toLocaleString()}
                  {result && <> · <button type="button" className="messengers-link" onClick={() => setShowOriginal((c) => ({ ...c, [m.id]: !c[m.id] }))}>{t(original ? 'translation_result' : 'translation_original')}</button></>}
                </small>
              </div>
            );
          })}
        </div>
        {canSend ? (
          <form onSubmit={send} className="messengers-send">
            <input value={draft} maxLength={4000} placeholder={t('messengers_message')} onChange={(e) => setDraft(e.target.value)} />
            <button type="submit" className="translation-button translation-button-primary" disabled={sending || !draft.trim()}>{t('messengers_send')}</button>
          </form>
        ) : <p className="translation-description">{t('messengers_read_only')}</p>}
      </>}
    </div>
  );
};
