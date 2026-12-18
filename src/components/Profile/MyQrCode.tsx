import { createEffect, createMemo, createSignal, onCleanup, Show } from 'solid-js';
import { QrCode } from '../../ui/QrCode';
import { useAccountsStore } from '../../store/accountsStore';
import { messengerApi, type Pairing, type WhatsAppAccount } from '../../services/messengerApi';
import { telegramQrLink, whatsappQrLink } from '../../utils/profileQr';
import { t } from '../../i18n';
import './MyQrCode.css';

interface MyQrCodeProps {
  onClose: () => void;
}

/** What the engine says about a WhatsApp account's own number. */
type WaNumber = { phone: string } | { phone: null; reason: 'offline' | 'unsupported' };

/** Only a personal (phone-linked) account has a number, and the engine reports it while the account is online. */
async function loadWaNumber(accountId: string): Promise<WaNumber> {
  try {
    const list = await messengerApi<WhatsAppAccount[]>('GET', '/whatsapp/accounts');
    if (list.find((a) => a.account_id === accountId)?.kind !== 'personal') return { phone: null, reason: 'unsupported' };
    const pairing = await messengerApi<Pairing>('GET', '/whatsapp/accounts/' + encodeURIComponent(accountId) + '/pairing');
    return pairing.phone ? { phone: pairing.phone } : { phone: null, reason: 'offline' };
  } catch {
    return { phone: null, reason: 'offline' };
  }
}

/**
 * "My QR code" — like the native apps: a QR another phone can scan to open a chat with you.
 * Telegram accounts share the t.me link to the profile, WhatsApp accounts the wa.me link to the number.
 */
export const MyQrCode = (props: MyQrCodeProps) => {
  const accounts = useAccountsStore();
  const account = createMemo(() => accounts.accounts.find((a) => a.id === accounts.activeAccountId) ?? null);
  const [copied, setCopied] = createSignal(false);
  const isWa = () => account()?.kind === 'whatsapp';
  const [wa, setWa] = createSignal<WaNumber | null>(null);

  createEffect(() => (isWa() ? account()?.id ?? null : null), (accountId) => {
    if (!accountId) return;
    let alive = true;
    setWa(null);
    void loadWaNumber(accountId).then((next) => { if (alive) setWa(next); });
    return () => { alive = false; };
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); props.onClose(); }
  };
  window.addEventListener('keydown', onKey, true);
  onCleanup(() => window.removeEventListener('keydown', onKey, true));

  const info = () => account()?.userInfo;
  const waPhone = () => wa()?.phone ?? null;
  const link = () => {
    const u = info();
    if (!u) return null;
    return isWa() ? whatsappQrLink(waPhone()) : telegramQrLink(u.username, u.phone);
  };
  const missing = () => {
    if (!isWa()) return t('qr_no_username' as any);
    const state = wa();
    if (!state) return t('loading' as any);
    return state.phone === null && state.reason === 'unsupported' ? t('qr_wa_no_number' as any) : t('qr_wa_offline' as any);
  };

  const copyLink = async () => {
    const value = link();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — nothing to do
    }
  };

  return (
    <Show when={info()}>
      {(user) => (
        <div class="qr-overlay" onClick={() => props.onClose()}>
          <div class="qr-card" onClick={(e) => e.stopPropagation()}>
            <button class="qr-close" onClick={() => props.onClose()} title={t('close' as any)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            <h3 class="qr-title">{t('my_qr_code' as any)}</h3>

            <Show when={link()} fallback={<div class="qr-hint">{missing()}</div>}>
              {(href) => (
                <>
                  <div class="qr-code-box">
                    <QrCode value={href()} size={220} level="M" marginSize={2} />
                  </div>
                  <div class="qr-name">
                    {user().first_name} {user().last_name || ''}
                  </div>
                  <div class="qr-handle">{isWa() ? waPhone() : user().username ? `@${user().username}` : user().phone}</div>
                  <Show when={!isWa() && !user().username}>
                    <div class="qr-hint qr-hint-warn">{t('qr_phone_fallback_hint' as any)}</div>
                  </Show>
                  <div class="qr-hint">{isWa() ? t('qr_wa_scan_hint' as any) : t('qr_scan_hint' as any)}</div>
                  <button class="qr-copy-btn" onClick={copyLink}>
                    {copied() ? t('qr_link_copied' as any) : t('qr_copy_link' as any)}
                  </button>
                </>
              )}
            </Show>
          </div>
        </div>
      )}
    </Show>
  );
};
