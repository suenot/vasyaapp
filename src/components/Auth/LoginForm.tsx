import { useEffect, useRef, useState } from 'react';
import { AsYouType } from 'libphonenumber-js';
import { QRCodeSVG } from 'qrcode.react';
import { useTauriCommand } from '../../hooks/useTauriCommand';
import { useAuthStore } from '../../store/authStore';
import { useAccountsStore } from '../../store/accountsStore';
import { useTranslation } from '../../i18n';
import { LanguagePicker } from './LanguagePicker';
import { UserInfo } from '../../types/telegram';
import './LoginForm.css';

interface AuthToken {
  token_data: string;
  phone: string;
}

interface QrLoginCode {
  accountId: string;
  url: string;
  expiresAt: number;
}

type QrLoginStatus =
  | { status: 'pending'; url: string; expiresAt: number }
  | { status: 'password_required' }
  | { status: 'authorized'; user: UserInfo };

interface LoginFormProps {
  onCancel?: () => void;
}

/**
 * Format an international phone number as-you-type using per-country grouping
 * (libphonenumber, same rules as the native Telegram apps). A fixed mask like
 * `+X XXX XXX XX XX` mis-groups most countries — e.g. UZ `+998 90 829 55 93`
 * came out as `+9 989 082 95 59 3`.
 */
const formatPhone = (value: string): string => {
  const nums = value.replace(/\D/g, '');
  if (!nums) return value.includes('+') ? '+' : '';
  // AsYouType is stateful; use a fresh instance per call for a controlled input.
  return new AsYouType().input('+' + nums);
};

/** Strip formatting, return raw phone for API */
const stripPhone = (formatted: string): string => {
  const nums = formatted.replace(/\D/g, '');
  return nums ? '+' + nums : '';
};

const isQrSessionGone = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /QR login (session )?(expired|invalid|cancelled|not found|client missing)/i.test(message);
};

export const LoginForm = ({ onCancel }: LoginFormProps) => {
  const { t } = useTranslation();

  const [phone, setPhone] = useState('+');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'phone' | 'code' | 'qr' | '2fa'>('phone');
  const [error, setError] = useState('');
  const [authToken, setAuthToken] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [qrCode, setQrCode] = useState<QrLoginCode | null>(null);
  const [qrPolling, setQrPolling] = useState(false);
  const [qrSessionGone, setQrSessionGone] = useState(false);
  const [now, setNow] = useState(Date.now());
  const qrAccountRef = useRef<string | null>(null);
  const qrStartRef = useRef(false);
  const qrRequestIdRef = useRef(0);
  const qrTwoFactorRef = useRef(false);
  const mountedRef = useRef(true);

  const { setUser, setLoading } = useAuthStore();
  const { addAccount } = useAccountsStore();
  const requestLoginCode = useTauriCommand<AuthToken, { phone: string }>('request_login_code');
  const verifyCode = useTauriCommand<UserInfo, { token: string; code: string }>('verify_code');
  const checkPassword = useTauriCommand<UserInfo, { accountId: string; password: string }>('check_password');
  const checkQrPassword = useTauriCommand<UserInfo, { accountId: string; password: string }>('check_qr_password');
  const startQrLogin = useTauriCommand<QrLoginCode>('start_qr_login');
  const pollQrLogin = useTauriCommand<QrLoginStatus, { accountId: string }>('poll_qr_login');
  const cancelQrLogin = useTauriCommand<unknown, { accountId: string }>('cancel_qr_login');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const accountId = qrAccountRef.current;
      if (accountId) {
        qrAccountRef.current = null;
        void cancelQrLogin({ accountId }).catch(() => {});
      }
    };
  }, [cancelQrLogin]);

  useEffect(() => {
    if (step !== 'qr') return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (step !== 'qr' || !qrCode || !qrPolling) return;

    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const result = await pollQrLogin({ accountId: qrCode.accountId });
        if (!active || qrAccountRef.current !== qrCode.accountId) return;

        if (result.status === 'authorized') {
          qrAccountRef.current = null;
          setQrPolling(false);
          addAccount(qrCode.accountId, result.user);
          setUser(result.user);
          return;
        }
        if (result.status === 'password_required') {
          qrTwoFactorRef.current = true;
          setQrPolling(false);
          setStep('2fa');
          setError('');
          return;
        }

        setQrCode({ accountId: qrCode.accountId, url: result.url, expiresAt: result.expiresAt });
        timer = setTimeout(poll, 2000);
      } catch (err) {
        if (!active || qrAccountRef.current !== qrCode.accountId) return;
        setQrPolling(false);
        setQrSessionGone(isQrSessionGone(err));
        setError(err instanceof Error ? err.message : t('login_qr_error'));
      }
    };

    timer = setTimeout(poll, 2000);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [step, qrCode?.accountId, qrPolling, pollQrLogin, addAccount, setUser, t]);

  const cancelQrAttempt = () => {
    const accountId = qrAccountRef.current;
    qrAccountRef.current = null;
    qrTwoFactorRef.current = false;
    setQrCode(null);
    setQrPolling(false);
    setQrSessionGone(false);
    if (accountId) void cancelQrLogin({ accountId }).catch(() => {});
  };

  const handleQrStart = async () => {
    if (qrStartRef.current) return;
    qrStartRef.current = true;
    const requestId = ++qrRequestIdRef.current;
    setError('');
    setStep('qr');
    setQrCode(null);
    setQrSessionGone(false);
    try {
      const result = await startQrLogin();
      if (!mountedRef.current || qrRequestIdRef.current !== requestId) {
        void cancelQrLogin({ accountId: result.accountId }).catch(() => {});
        return;
      }
      qrAccountRef.current = result.accountId;
      setAuthToken(result.accountId);
      setQrCode(result);
      setQrPolling(true);
    } catch (err) {
      if (mountedRef.current && qrRequestIdRef.current === requestId) {
        setError(err instanceof Error ? err.message : t('login_qr_error'));
      }
    } finally {
      if (qrRequestIdRef.current === requestId) qrStartRef.current = false;
    }
  };

  const handleQrBack = () => {
    qrStartRef.current = false;
    qrRequestIdRef.current++;
    cancelQrAttempt();
    setAuthToken('');
    setStep('phone');
    setError('');
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhone(e.target.value);
    setPhone(formatted);
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const raw = stripPhone(phone);
    if (raw.length < 8) {
      setError(t('login_phone_error'));
      return;
    }

    try {
      setSubmitting(true);
      setLoading(true);
      const result = await requestLoginCode({ phone: raw });
      setAuthToken(result.token_data);
      setStep('code');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Login code request failed:', msg);
      setError(msg || t('login_request_error'));
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(val);
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!code.trim()) {
      setError(t('login_code_error'));
      return;
    }

    try {
      setSubmitting(true);
      setLoading(true);
      const user = await verifyCode({ token: authToken, code });
      addAccount(authToken, user);
      setUser(user);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      if (errorMsg.includes('2FA') || errorMsg.includes('password required')) {
        setStep('2fa');
        setError('');
      } else {
        setError(errorMsg);
      }
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!password.trim()) {
      setError(t('login_2fa_error'));
      return;
    }

    const qrPasswordAttempt = qrTwoFactorRef.current;
    const accountId = authToken;
    try {
      setSubmitting(true);
      setLoading(true);
      const user = qrPasswordAttempt
        ? await checkQrPassword({ accountId, password })
        : await checkPassword({ accountId, password });
      if (qrPasswordAttempt && (!mountedRef.current || qrAccountRef.current !== accountId)) return;
      if (qrPasswordAttempt) {
        qrAccountRef.current = null;
        qrTwoFactorRef.current = false;
      }
      addAccount(accountId, user);
      setUser(user);
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : t('login_2fa_wrong'));
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (step === '2fa') {
      if (qrTwoFactorRef.current) {
        handleQrBack();
      } else {
        setStep('code');
      }
      setPassword('');
    } else if (step === 'code') {
      setStep('phone');
      setCode('');
      setAuthToken('');
    }
    setError('');
  };

  return (
    <div class="login-container">
      {/* Back button — only when cancellable (adding an account). Pinned to the top so it
          stays reachable even while the keyboard covers the Cancel button in the card. */}
      {onCancel && (
        <button class="login-back-button" onClick={onCancel} disabled={submitting} aria-label={t('cancel')} title={t('cancel')}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </button>
      )}
      <LanguagePicker />

      <div class="login-card">
        <div class="login-logo-container">
          <img src="/vasyapp.svg" alt="Vasyapp Logo" class="login-logo" />
        </div>
        <h1 class="login-title">Vasyapp</h1>

        {step === 'phone' && (
          <form onSubmit={handlePhoneSubmit} class="login-form">
            <p class="login-subtitle">{t('login_title')}</p>
            <input
              type="tel"
              class="login-input"
              placeholder={t('login_phone_placeholder')}
              value={phone}
              onChange={handlePhoneChange}
              disabled={submitting}
              autoFocus
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
            {error && <div class="login-error">{error}</div>}
            <button type="submit" class="login-button" disabled={submitting}>
              {submitting ? t('login_sending') : t('login_continue')}
            </button>
            <button type="button" class="login-button-secondary" onClick={handleQrStart} disabled={submitting}>{t('login_qr_button')}</button>
            {onCancel && <button type="button" class="login-button-secondary" onClick={onCancel} disabled={submitting}>{t('cancel')}</button>}
          </form>
        )}

        {step === 'qr' && (
          <div class="login-form">
            <p class="login-subtitle">{t('login_qr_title')}</p>
            {qrCode && !qrSessionGone && qrCode.expiresAt * 1000 > now ? (
              <div class="login-qr-code"><QRCodeSVG value={qrCode.url} size={220} level="M" marginSize={2} /></div>
            ) : (
              <div class="login-qr-wait" role="status">{qrCode ? t('login_qr_refreshing') : t('loading')}</div>
            )}
            {qrCode && <p class="login-qr-hint">{t('login_qr_instructions')}</p>}
            {error && <div class="login-error" role="alert">{error}</div>}
            {error && <button type="button" class="login-button" onClick={() => {
              if (qrCode && !qrSessionGone) {
                setError('');
                setQrPolling(true);
              } else {
                cancelQrAttempt();
                void handleQrStart();
              }
            }}>{t('login_qr_retry')}</button>}
            <button type="button" class="login-button-secondary" onClick={handleQrBack}>{t('login_qr_use_phone')}</button>
          </div>
        )}

        {step === 'code' && (
          <form onSubmit={handleCodeSubmit} class="login-form">
            <p class="login-subtitle">{t('login_code_sent')}<br /><strong>{phone}</strong></p>
            <input
              type="text"
              class="login-input login-input-code"
              placeholder={t('login_code_placeholder')}
              value={code}
              onChange={handleCodeChange}
              disabled={submitting}
              inputmode="numeric"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
              autoFocus
            />
            {error && <div class="login-error">{error}</div>}
            <button type="submit" class="login-button" disabled={submitting}>
              {submitting ? t('login_checking') : t('login_sign_in')}
            </button>
            <button type="button" class="login-button-secondary" onClick={handleBack} disabled={submitting}>{t('login_change_number')}</button>
          </form>
        )}

        {step === '2fa' && (
          <form onSubmit={handlePasswordSubmit} class="login-form">
            <p class="login-subtitle">{t('login_2fa_title')}<br />{t('login_2fa_subtitle')}</p>
            <input
              type="password"
              class="login-input"
              placeholder={t('login_2fa_placeholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              autoFocus
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
            {error && <div class="login-error">{error}</div>}
            <button type="submit" class="login-button" disabled={submitting}>
              {submitting ? t('login_checking') : t('login_2fa_confirm')}
            </button>
            <button type="button" class="login-button-secondary" onClick={handleBack} disabled={submitting}>{t('back')}</button>
          </form>
        )}
      </div>
    </div>
  );
};
