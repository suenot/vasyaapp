import { createMemo, createSignal, onCleanup, Show } from 'solid-js';
import { QrCode } from '../../ui/QrCode';
import { useAccountsStore } from '../../store/accountsStore';
import { t } from '../../i18n';
import './MyQrCode.css';

interface MyQrCodeProps {
  onClose: () => void;
}

/**
 * "My QR code" — like the native Telegram app: a QR with the t.me deep link
 * to your profile that another phone can scan to open a chat with you.
 */
export const MyQrCode = (props: MyQrCodeProps) => {
  const accounts = useAccountsStore();
  const account = createMemo(() => accounts.accounts.find((a) => a.id === accounts.activeAccountId) ?? null);
  const [copied, setCopied] = createSignal(false);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); props.onClose(); }
  };
  window.addEventListener('keydown', onKey, true);
  onCleanup(() => window.removeEventListener('keydown', onKey, true));

  const info = () => account()?.userInfo;
  // Prefer the username link (works for everyone); fall back to the phone link
  // (resolves only if the user's privacy settings allow finding them by phone).
  const link = () => {
    const u = info();
    if (!u) return null;
    const phoneDigits = (u.phone || '').replace(/\D/g, '');
    return u.username ? `https://t.me/${u.username}` : phoneDigits ? `https://t.me/+${phoneDigits}` : null;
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

            <Show when={link()} fallback={<div class="qr-hint">{t('qr_no_username' as any)}</div>}>
              {(href) => (
                <>
                  <div class="qr-code-box">
                    <QrCode value={href()} size={220} level="M" marginSize={2} />
                  </div>
                  <div class="qr-name">
                    {user().first_name} {user().last_name || ''}
                  </div>
                  <div class="qr-handle">{user().username ? `@${user().username}` : user().phone}</div>
                  <Show when={!user().username}>
                    <div class="qr-hint qr-hint-warn">{t('qr_phone_fallback_hint' as any)}</div>
                  </Show>
                  <div class="qr-hint">{t('qr_scan_hint' as any)}</div>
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
