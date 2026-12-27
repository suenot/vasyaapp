import { createEffect, createMemo, createSignal, For, onCleanup, onSettled, Show, untrack } from 'solid-js';
import { t } from '../../i18n';
import type { TranslationKey } from '../../i18n/locales/en';
import type { UserInfo } from '../../types/telegram';
import { messengerApi, type AutomationAccount, type DiscordAccount, type EmailAccount, type EmailOptions, type Pairing, type WhatsAppAccount, type WhatsAppKind } from '../../services/messengerApi';
import { gatewayStatusKey } from '../../services/discord';
import { accountsPath, automationStatusKey, isPending, needsSignIn, signedInOnce, signInPath } from '../../services/automation';
import { emailPresetFor } from '../../services/emailPresets';
import { refreshProviderAccounts } from '../../services/providerAccounts';
import { removeAccountFromDevice } from '../../services/accountActions';
import { removeQuestion, SERVICES, serviceInfo, serviceName, serviceOf, type ServiceKind } from '../../services/accountServices';
import { AUTOMATION_KINDS, AUTOMATION_NETWORKS, isAutomationKind, type AutomationKind } from '../../transport/automationNetworks';
import { useAccountsStore } from '../../store/accountsStore';
import { useAddAccountStore } from '../../store/addAccountStore';
import { ServicePicker } from '../Accounts/ServicePicker';
import { AddDiscord, DiscordPanel } from './DiscordPanel';
import { AddAutomationAccount } from './AddAutomationAccount';
import { GoogleSignIn, MailAppAccounts } from './EmailSignIn';
import { QrCode } from '../../ui/QrCode';
import './TranslationSettings.css';
import './AccountsSettings.css';

const MAX_EXPORT_BYTES = 8 * 1024 * 1024;
const WHATSAPP_MODES: readonly WhatsAppKind[] = ['import', 'cloud', 'personal'];
/** What the add area shows: the button, the network picker, or one network's own steps. */
type Step = null | 'pick' | Exclude<ServiceKind, 'telegram'> | WhatsAppKind;
type InputEvent = Event & { currentTarget: HTMLInputElement };

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
const keyOf = (prefix: string, kind: string) => (prefix + kind) as TranslationKey;
const emailDetail = (via: EmailAccount['via']) => (via === 'mail_app' ? 'Apple Mail' : via === 'google' ? 'Google' : undefined);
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
  discord?: DiscordAccount;
  automation?: { kind: AutomationKind; account: AutomationAccount };
}

interface Props {
  onClose: () => void;
  /** Open with this network's add form already shown (from the add-account chooser). */
  initialAdd?: ServiceKind;
}

/** Settings > Accounts: every account of every network in one list, with open, add and remove. */
export const AccountsSettings = (props: Props) => {
  const accountsState = useAccountsStore();
  // The engine knows more about its accounts than the shared list (WhatsApp kind, pairing, a just-added one).
  // Until it answers, or when it is off, its accounts are shown as the shared list knows them.
  const [whatsapp, setWhatsapp] = createSignal<WhatsAppAccount[] | null>(null);
  const [email, setEmail] = createSignal<EmailAccount[] | null>(null);
  const [discord, setDiscord] = createSignal<DiscordAccount[] | null>(null);
  const [automation, setAutomation] = createSignal<Partial<Record<AutomationKind, AutomationAccount[] | null>>>({});
  const [panelFor, setPanelFor] = createSignal<string | null>(null);
  const initialStep = untrack(() => (props.initialAdd && props.initialAdd !== 'telegram' ? props.initialAdd : null));
  const [step, setStep] = createSignal<Step>(initialStep);
  const automationStep = (): AutomationKind | null => { const s = step(); return isAutomationKind(s) ? s : null; };
  const [pairingFor, setPairingFor] = createSignal<string | null>(null);
  const [busy, setBusy] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const loadWhatsapp = async () => {
    const list = await messengerApi<WhatsAppAccount[]>('GET', '/whatsapp/accounts').catch(() => null);
    setWhatsapp(list);
  };
  const loadEmail = async () => {
    const list = await messengerApi<EmailAccount[]>('GET', '/email/accounts').catch(() => null);
    setEmail(list);
  };
  const loadDiscord = async () => {
    const list = await messengerApi<DiscordAccount[]>('GET', '/discord/accounts').catch(() => null);
    setDiscord(list);
  };
  const loadAutomation = async (kind: AutomationKind) => {
    const list = await messengerApi<AutomationAccount[]>('GET', accountsPath(kind)).catch(() => null);
    setAutomation((all) => ({ ...all, [kind]: list }));
  };
  onSettled(() => { void loadWhatsapp(); void loadEmail(); void loadDiscord(); AUTOMATION_KINDS.forEach((kind) => void loadAutomation(kind)); });
  // While a sign-in window is open or a browser starts, the status in the list follows it.
  createEffect(() => AUTOMATION_KINDS.filter((kind) => automation()[kind]?.some(isPending)).join(' '), (pending) => {
    if (!pending) return;
    const kinds = pending.split(' ').filter(isAutomationKind);
    const timer = window.setInterval(() => { kinds.forEach((kind) => void loadAutomation(kind)); }, 2500);
    return () => window.clearInterval(timer);
  });
  // Adding or removing an account here changes the account list of the main interface.
  onCleanup(() => { void refreshProviderAccounts(); });

  const rowsOf = (kind: ServiceKind): Row[] => {
    const wa = whatsapp();
    if (kind === 'whatsapp' && wa) {
      return wa.map((w) => ({ id: w.account_id, kind, name: w.label, detail: t(keyOf('messengers_kind_', w.kind)), whatsapp: w }));
    }
    const mail = email();
    if (kind === 'email' && mail) return mail.map((e) => ({ id: e.account_id, kind, name: e.email, detail: emailDetail(e.via) }));
    const bots = discord();
    if (kind === 'discord' && bots) {
      return bots.map((d) => ({ id: d.account_id, kind, name: d.bot_name, detail: t(gatewayStatusKey(d.gateway)), discord: d }));
    }
    const people = isAutomationKind(kind) ? automation()[kind] : null;
    if (isAutomationKind(kind) && people) {
      return people.map((p) => ({
        id: p.account_id,
        kind,
        name: p.name || p.handle || AUTOMATION_NETWORKS[kind].name,
        detail: (p.status === 'error' && p.error?.message) || t(automationStatusKey(p.status)),
        automation: { kind, account: p },
      }));
    }
    return accountsState.accounts.filter((a) => serviceOf(a) === kind).map((a) => ({
      id: a.id,
      kind,
      name: [a.userInfo.first_name, a.userInfo.last_name].filter(Boolean).join(' '),
      detail: kind === 'telegram' ? telegramDetail(a.userInfo) : undefined,
    }));
  };
  const groups = createMemo(() => SERVICES.map((kind) => ({ kind, rows: rowsOf(kind) })).filter((group) => group.rows.length > 0));

  // The add area sits under the whole list, so with several networks its button would be below the edge of the window.
  let content!: HTMLDivElement;
  // A memo, so that a reload of the same list does not take back the place the user scrolled to.
  // It counts groups and rows: a new group adds a heading, and a network can also add accounts to a group that is already there.
  const addArea = createMemo(() => (step() === null ? '' : `${step()} ${groups().map((group) => group.rows.length).join(' ')}`));
  createEffect(addArea, (shown) => {
    if (shown) content.querySelector('.accounts-add')?.scrollIntoView({ block: 'nearest' });
  });

  const open = async (row: Row) => {
    if (!useAccountsStore.getState().accounts.some((a) => a.id === row.id)) await refreshProviderAccounts();
    useAccountsStore.getState().setActiveAccount(row.id);
    props.onClose();
  };

  const signInAgain = async (row: Row) => {
    if (!row.automation) return;
    const { kind, account } = row.automation;
    setBusy(row.id); setError(null);
    try {
      await messengerApi('POST', signInPath(kind, account));
      await loadAutomation(kind);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(null); }
  };

  const remove = async (row: Row) => {
    if (!window.confirm(removeQuestion(row.kind, row.name, t))) return;
    setBusy(row.id); setError(null);
    try {
      await removeAccountFromDevice({ id: row.id, kind: row.kind });
      if (pairingFor() === row.id) setPairingFor(null);
      if (row.kind === 'whatsapp') await loadWhatsapp();
      if (row.kind === 'email') await loadEmail();
      if (row.kind === 'discord') { if (panelFor() === row.id) setPanelFor(null); await loadDiscord(); }
      if (isAutomationKind(row.kind)) await loadAutomation(row.kind);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(null); }
  };

  const pick = (kind: ServiceKind) => {
    if (kind !== 'telegram') { setStep(kind); return; }
    // Telegram signs in on its own form, a dialog over the open account; the settings close on the way there.
    useAddAccountStore.getState().setTelegramLogin('settings');
    props.onClose();
  };

  return (
    <div class="settings-content accounts-settings" ref={(element) => { content = element; }}>
      <h2>{t('accounts_title')}</h2>
      <p class="translation-description">{t('accounts_description')}</p>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
      <Show when={groups().length === 0}><p class="translation-description">{t('accounts_none')}</p></Show>

      <For each={groups()} keyed={(group) => group.kind}>
        {(group) => (
          <section class="accounts-group" data-kind={group().kind}>
            <h3 class="accounts-subtitle">{serviceName(group().kind, t)}</h3>
            <ul class="accounts-list">
              <For each={group().rows} keyed={(row) => row.id}>
                {(row) => {
                  const current = () => row().id === accountsState.activeAccountId;
                  const wa = () => row().whatsapp;
                  const openable = () => { const p = row().automation?.account; return !p || signedInOnce(p); };
                  const asksSignIn = () => { const p = row().automation?.account; return !!p && needsSignIn(p); };
                  return (
                    <li class={'accounts-row' + (current() ? ' current' : '')} data-kind={row().kind}>
                      <div class="accounts-row-main">
                        <span class="accounts-avatar" aria-hidden="true">{(row().name.trim().charAt(0) || '?').toUpperCase()}</span>
                        <span class="accounts-text">
                          <strong>{row().name}</strong>
                          <Show when={row().detail}><small>{row().detail}</small></Show>
                        </span>
                        <span class="accounts-actions">
                          <Show
                            when={current()}
                            fallback={
                              <Show when={openable()}>
                                <button type="button" class="translation-button" onClick={() => void open(row())}>{t('accounts_open')}</button>
                              </Show>
                            }
                          >
                            <span class="accounts-current">{t('accounts_current')}</span>
                          </Show>
                          <Show when={asksSignIn()}>
                            <button type="button" class="translation-button translation-button-primary" disabled={busy() === row().id} onClick={() => void signInAgain(row())}>{t('automation_sign_in_again')}</button>
                          </Show>
                          <Show when={wa()?.kind === 'personal'}>
                            <button type="button" class="translation-button" aria-expanded={pairingFor() === row().id ? 'true' : 'false'} onClick={() => setPairingFor(pairingFor() === row().id ? null : row().id)}>{t('messengers_link_phone')}</button>
                          </Show>
                          <Show when={row().discord}>
                            <button type="button" class="translation-button" aria-expanded={panelFor() === row().id ? 'true' : 'false'} onClick={() => setPanelFor(panelFor() === row().id ? null : row().id)}>{t('discord_panel')}</button>
                          </Show>
                          <button type="button" class="translation-button translation-button-subtle" disabled={busy() === row().id} onClick={() => void remove(row())}>
                            {busy() === row().id && row().kind === 'telegram' ? t('logging_out') : t(serviceInfo(row().kind).removeKey)}
                          </button>
                        </span>
                      </div>
                      <Show when={wa()?.kind === 'cloud' && wa()?.webhook_path}>
                        <small class="accounts-hint">{t('messengers_webhook')}: <code>{wa()?.webhook_path}</code></small>
                      </Show>
                      <Show when={pairingFor() === row().id}><PairingPanel accountId={row().id} /></Show>
                      <Show when={panelFor() === row().id && row().discord}><DiscordPanel accountId={row().id} /></Show>
                    </li>
                  );
                }}
              </For>
            </ul>
          </section>
        )}
      </For>

      <Show when={step() === null}>
        <div class="translation-actions accounts-add">
          <button type="button" class="translation-button translation-button-primary" onClick={() => setStep('pick')}>{t('add_account')}</button>
        </div>
      </Show>
      <Show when={step() === 'pick'}>
        <div class="accounts-add">
          <h3 class="accounts-subtitle">{t('add_account_choose')}</h3>
          <ServicePicker onPick={pick} />
          <div class="translation-actions">
            <button type="button" class="translation-button" onClick={() => setStep(null)}>{t('cancel')}</button>
          </div>
        </div>
      </Show>
      <Show when={step() === 'whatsapp'}>
        <div class="accounts-add">
          <h3 class="accounts-subtitle">{serviceName('whatsapp', t)}</h3>
          <div class="translation-actions">
            <For each={WHATSAPP_MODES}>
              {(mode) => (
                <button type="button" class="translation-button" onClick={() => setStep(mode)}>{t(keyOf('messengers_add_', mode))}</button>
              )}
            </For>
            <button type="button" class="translation-button translation-button-subtle" onClick={() => setStep(null)}>{t('cancel')}</button>
          </div>
        </div>
      </Show>
      <Show when={isWhatsAppMode(step()) ? (step() as WhatsAppKind) : null} keyed>
        {(mode) => (
          <AddAccount mode={mode} onCancel={() => setStep(null)} onDone={async (created) => {
            setStep(null); await loadWhatsapp();
            if (created?.kind === 'personal') setPairingFor(created.account_id);
          }} />
        )}
      </Show>
      <Show when={step() === 'discord'}>
        <AddDiscord onCancel={() => setStep(null)} onDone={async (created) => { setStep(null); await loadDiscord(); setPanelFor(created.account_id); }} />
      </Show>
      <Show when={automationStep()}>
        {(kind) => <AddAutomationAccount kind={kind()} onCancel={() => setStep(null)} onDone={async () => { const added = kind(); setStep(null); await loadAutomation(added); }} />}
      </Show>
      <Show when={step() === 'email'}>
        <AddEmail onCancel={() => setStep(null)} onAdded={loadEmail} onDone={async () => { setStep(null); await loadEmail(); }} />
      </Show>
    </div>
  );
};

const AddAccount = (props: { mode: WhatsAppKind; onCancel: () => void; onDone: (created: WhatsAppAccount | null) => Promise<void> }) => {
  const [label, setLabel] = createSignal('');
  const [me, setMe] = createSignal('');
  const [file, setFile] = createSignal<File | null>(null);
  const [phoneId, setPhoneId] = createSignal('');
  const [accessToken, setAccessToken] = createSignal('');
  const [appSecret, setAppSecret] = createSignal('');
  const [verifyToken, setVerifyToken] = createSignal('');
  const [risk, setRisk] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null); setBusy(true);
    try {
      let created: WhatsAppAccount;
      const mode = props.mode;
      if (mode === 'import') {
        const picked = file();
        if (!picked) throw new Error(t('messengers_pick_file'));
        if (picked.size > MAX_EXPORT_BYTES) throw new Error(t('messengers_file_too_big'));
        const text = await picked.text();
        created = await messengerApi<WhatsAppAccount>('POST', '/whatsapp/accounts', { kind: 'import', label: label().trim() || 'WhatsApp', me: me().trim() || undefined });
        try {
          await messengerApi('POST', '/whatsapp/accounts/' + created.account_id + '/import', { text, filename: picked.name, utc_offset_minutes: -new Date().getTimezoneOffset() });
        } catch (cause) {
          await messengerApi('DELETE', '/whatsapp/accounts/' + created.account_id).catch(() => undefined);
          throw cause;
        }
      } else if (mode === 'cloud') {
        created = await messengerApi<WhatsAppAccount>('POST', '/whatsapp/accounts', {
          kind: 'cloud', label: label().trim() || 'WhatsApp Business', phone_number_id: phoneId().trim(),
          access_token: accessToken().trim(), app_secret: appSecret().trim(), verify_token: verifyToken().trim(),
        });
      } else {
        created = await messengerApi<WhatsAppAccount>('POST', '/whatsapp/accounts', { kind: 'personal', label: label().trim() || 'WhatsApp', accept_tos_risk: risk() });
      }
      await props.onDone(created);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} class="accounts-add">
      <h3 class="accounts-subtitle">{t(keyOf('messengers_add_', props.mode))}</h3>
      <Show when={props.mode === 'import'}><p class="translation-description">{t('messengers_import_help')}</p></Show>
      <Show when={props.mode === 'cloud'}><p class="translation-description">{t('messengers_cloud_help')}</p></Show>
      <Show when={props.mode === 'personal'}><p class="translation-error" role="note">{t('messengers_personal_warning')}</p></Show>
      <fieldset class="translation-fields" disabled={busy()}>
        <label class="translation-field"><span>{t('translation_profile_name')}</span>
          <input value={label()} maxlength={60} autocomplete="off" onInput={(e) => setLabel(e.currentTarget.value)} /></label>
        <Show when={props.mode === 'import'}>
          <label class="translation-field"><span>{t('messengers_your_name')}</span>
            <input value={me()} maxlength={80} autocomplete="off" onInput={(e) => setMe(e.currentTarget.value)} />
            <small>{t('messengers_your_name_help')}</small></label>
          <label class="translation-field"><span>{t('messengers_export_file')}</span>
            <input type="file" accept=".txt,text/plain" onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)} /></label>
        </Show>
        <Show when={props.mode === 'cloud'}>
          <label class="translation-field"><span>{t('wa_phone_number_id')}</span><input value={phoneId()} autocomplete="off" required onInput={(e) => setPhoneId(e.currentTarget.value)} /></label>
          <label class="translation-field"><span>{t('wa_access_token')}</span><input type="password" value={accessToken()} autocomplete="new-password" required onInput={(e) => setAccessToken(e.currentTarget.value)} /></label>
          <label class="translation-field"><span>{t('wa_app_secret')}</span><input type="password" value={appSecret()} autocomplete="new-password" required onInput={(e) => setAppSecret(e.currentTarget.value)} /></label>
          <label class="translation-field"><span>{t('wa_verify_token')}</span><input value={verifyToken()} autocomplete="off" required onInput={(e) => setVerifyToken(e.currentTarget.value)} /></label>
        </Show>
        <Show when={props.mode === 'personal'}>
          <label class="accounts-check"><input type="checkbox" checked={risk()} onChange={(e) => setRisk(e.currentTarget.checked)} /> {t('messengers_personal_accept')}</label>
        </Show>
        <div class="translation-actions">
          <button type="submit" class="translation-button translation-button-primary" disabled={busy() || (props.mode === 'personal' && !risk())}>{busy() ? t('translation_saving') : t('save')}</button>
          <button type="button" class="translation-button" onClick={() => props.onCancel()}>{t('messengers_cancel')}</button>
        </div>
      </fieldset>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </form>
  );
};

const PairingPanel = (props: { accountId: string }) => {
  const [pairing, setPairing] = createSignal<Pairing | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  createEffect(() => props.accountId, (accountId) => {
    let alive = true;
    const tick = async () => {
      try {
        const next = await messengerApi<Pairing>('GET', '/whatsapp/accounts/' + accountId + '/pairing');
        if (alive) { setPairing(next); setError(null); }
      } catch (cause) { if (alive) setError(errorText(cause)); }
    };
    void tick();
    const timer = window.setInterval(() => { void tick(); }, 2500);
    return () => { alive = false; window.clearInterval(timer); };
  });
  return (
    <div class="accounts-pairing" role="status">
      <Show when={error()}><p class="translation-error">{error()}</p></Show>
      <Show when={pairing()?.state === 'connected'}><p>{t('messengers_connected')}</p></Show>
      <Show when={pairing()?.state === 'logged_out'}><p class="translation-error">{t('messengers_logged_out')}</p></Show>
      <Show when={pairing()?.qr}>
        {(qr) => (
          <>
            <div class="login-qr-code"><QrCode value={qr()} size={220} level="M" marginSize={2} /></div>
            <p class="translation-description">{t('messengers_scan_help')}</p>
          </>
        )}
      </Show>
      <Show when={!pairing() && !error()}><p>{t('loading')}</p></Show>
    </div>
  );
};

/** `onAdded`: the list has a new mailbox, and more may follow; `onDone`: this was the only one. */
const AddEmail = (props: { onCancel: () => void; onAdded: () => Promise<void>; onDone: (created: EmailAccount) => Promise<void> }) => {
  const [options, setOptions] = createSignal<EmailOptions>({ mail_app: false, google: false });
  // An engine before 0.20 has no such route: a password is then the only way.
  onSettled(() => { messengerApi<EmailOptions>('GET', '/email/options').then((found) => { setOptions(found); }, () => undefined); });
  const [email, setEmail] = createSignal('');
  const [username, setUsername] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [imapHost, setImapHost] = createSignal('');
  const [imapPort, setImapPort] = createSignal('993');
  const [smtpHost, setSmtpHost] = createSignal('');
  const [smtpPort, setSmtpPort] = createSignal('465');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  // Servers and ports of well-known providers follow the address; a server field the person edited is left alone.
  let serversEdited = false;
  const preset = createMemo(() => emailPresetFor(email()));
  const domain = createMemo(() => (email().includes('@') ? email().split('@').pop()!.trim().toLowerCase() : ''));
  const onEmail = (value: string) => {
    setEmail(value);
    if (serversEdited) return;
    // Proton is only reachable through its local Bridge, which the engine does not allow yet: nothing to fill.
    const found = emailPresetFor(value);
    if (found?.notes?.includes('proton_bridge')) { setImapHost(''); setSmtpHost(''); return; }
    setImapHost(found?.imap ?? ''); setImapPort(String(found?.imapPort ?? 993));
    setSmtpHost(found?.smtp ?? ''); setSmtpPort(String(found?.smtpPort ?? 465));
  };
  const editServer = (set: (v: string) => void) => (e: InputEvent) => { serversEdited = true; set(e.currentTarget.value); };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null); setBusy(true);
    try {
      const created = await messengerApi<EmailAccount>('POST', '/email/accounts', {
        email: email().trim(), imap_host: imapHost().trim(), imap_port: Number(imapPort()), smtp_host: smtpHost().trim(),
        smtp_port: Number(smtpPort()), username: username().trim() || email().trim(), password: password(),
      });
      setPassword('');
      await props.onDone(created);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} class="accounts-add">
      <h3 class="accounts-subtitle">{t('messengers_email_add')}</h3>
      <Show when={options().mail_app}><MailAppAccounts onAdded={props.onAdded} /></Show>
      <Show when={options().google}><GoogleSignIn onDone={props.onDone} /></Show>
      <Show when={options().mail_app || options().google}><h3 class="accounts-subtitle">{t('email_password_title')}</h3></Show>
      <p class="translation-description">{t('messengers_email_help')}</p>
      <p class="translation-description">{t('messengers_email_note')}</p>
      <fieldset class="translation-fields" disabled={busy()}>
        <label class="translation-field"><span>{t('messengers_email_address')}</span>
          <input type="email" value={email()} required autocomplete="off" onInput={(e) => onEmail(e.currentTarget.value)} />
          <Show when={preset()}>{(found) => <small>{t('email_preset_found')}{found().notes?.map((n) => ' ' + t(('email_note_' + n) as TranslationKey)).join('')}</small>}</Show>
          <Show when={!preset() && domain().includes('.')}><small>{t('email_preset_unknown')}</small></Show></label>
        <label class="translation-field"><span>{t('messengers_email_username')}</span>
          <input value={username()} autocomplete="off" placeholder={email()} onInput={(e) => setUsername(e.currentTarget.value)} /></label>
        <label class="translation-field"><span>{t('messengers_email_password')}</span>
          <input type="password" value={password()} required autocomplete="new-password" onInput={(e) => setPassword(e.currentTarget.value)} />
          <small>{t('messengers_email_password_help')}</small></label>
        <label class="translation-field"><span>IMAP</span>
          <input value={imapHost()} required autocomplete="off" placeholder={domain() ? 'imap.' + domain() : 'imap.example.com'} onInput={editServer(setImapHost)} />
          <input type="number" min={1} max={65535} value={imapPort()} required aria-label="IMAP port" onInput={editServer(setImapPort)} /></label>
        <label class="translation-field"><span>SMTP</span>
          <input value={smtpHost()} required autocomplete="off" placeholder={domain() ? 'smtp.' + domain() : 'smtp.example.com'} onInput={editServer(setSmtpHost)} />
          <input type="number" min={1} max={65535} value={smtpPort()} required aria-label="SMTP port" onInput={editServer(setSmtpPort)} /></label>
        <div class="translation-actions">
          <button type="submit" class="translation-button translation-button-primary" disabled={busy()}>{busy() ? t('translation_saving') : t('save')}</button>
          <button type="button" class="translation-button" onClick={() => props.onCancel()}>{t('messengers_cancel')}</button>
        </div>
      </fieldset>
      <Show when={error()}>{(message) => <div class="translation-error" role="alert"><p>{message()}</p></div>}</Show>
    </form>
  );
};
