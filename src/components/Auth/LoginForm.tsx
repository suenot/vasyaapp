import { createEffect, createSignal, Match, onCleanup, Show, Switch } from 'solid-js';
import { AsYouType } from 'libphonenumber-js';
import { useTauriCommand } from '../../hooks/useTauriCommand';
import { useAuthStore } from '../../store/authStore';
import { useAccountsStore } from '../../store/accountsStore';
import { useAddAccountStore } from '../../store/addAccountStore';
import { ServiceIcon } from '../Accounts/ServiceIcon';
import { t } from '../../i18n';
import { LanguagePicker } from './LanguagePicker';
import { UserInfo } from '../../types/telegram';
import { QrCode } from '../../ui/QrCode';
import { focusOnMount } from '../../ui/focus';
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
  /** Adding one more account: a dialog over the open app instead of the full-screen first sign-in. */
  dialog?: boolean;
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

type Step = 'phone' | 'code' | 'qr' | '2fa';

export const LoginForm = (props: LoginFormProps) => {
  const [phone, setPhone] = createSignal('+');
  const [code, setCode] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [step, setStep] = createSignal<Step>('phone');
  const [error, setError] = createSignal('');
  const [authToken, setAuthToken] = createSignal<string>('');
  const [submitting, setSubmitting] = createSignal(false);
  const [qrCode, setQrCode] = createSignal<QrLoginCode | null>(null);
  const [qrPolling, setQrPolling] = createSignal(false);
  const [qrSessionGone, setQrSessionGone] = createSignal(false);
  const [now, setNow] = createSignal(Date.now());
  let qrAccount: string | null = null;
  let qrStarting = false;
  let qrRequestId = 0;
  let qrTwoFactor = false;
  let mounted = true;

  const setUser = (user: UserInfo) => useAuthStore.getState().setUser(user);
  const setLoading = (loading: boolean) => useAuthStore.getState().setLoading(loading);
  // Signed in: the account opens and the form goes, also when it was already on this device.
  const addAccount = (id: string, user: UserInfo) => {
    const accounts = useAccountsStore.getState();
    accounts.addAccount(id, user);
    accounts.setActiveAccount(id);
    useAddAccountStore.getState().setTelegramLogin(null);
  };
  const requestLoginCode = useTauriCommand<AuthToken, { phone: string }>('request_login_code');
  const verifyCode = useTauriCommand<UserInfo, { token: string; code: string }>('verify_code');
  const checkPassword = useTauriCommand<UserInfo, { accountId: string; password: string }>('check_password');
  const checkQrPassword = useTauriCommand<UserInfo, { accountId: string; password: string }>('check_qr_password');
  const startQrLogin = useTauriCommand<QrLoginCode>('start_qr_login');
  const pollQrLogin = useTauriCommand<QrLoginStatus, { accountId: string }>('poll_qr_login');
  const cancelQrLogin = useTauriCommand<unknown, { accountId: string }>('cancel_qr_login');

  onCleanup(() => {
    mounted = false;
    const accountId = qrAccount;
    if (accountId) {
      qrAccount = null;
      void cancelQrLogin({ accountId }).catch(() => {});
    }
  });

  createEffect(() => step() === 'qr', (isQr) => {
    if (!isQr) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  });

  createEffect(
    () => ({ active: step() === 'qr' && qrPolling(), accountId: qrCode()?.accountId }),
    ({ active: on, accountId }) => {
      if (!on || !accountId) return;

      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const poll = async () => {
        try {
          const result = await pollQrLogin({ accountId });
          if (!active || qrAccount !== accountId) return;

          if (result.status === 'authorized') {
            qrAccount = null;
            setQrPolling(false);
            addAccount(accountId, result.user);
            setUser(result.user);
            return;
          }
          if (result.status === 'password_required') {
            qrTwoFactor = true;
            setQrPolling(false);
            setStep('2fa');
            setError('');
            return;
          }

          setQrCode({ accountId, url: result.url, expiresAt: result.expiresAt });
          timer = setTimeout(poll, 2000);
        } catch (err) {
          if (!active || qrAccount !== accountId) return;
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
    },
  );

  const cancelQrAttempt = () => {
    const accountId = qrAccount;
    qrAccount = null;
    qrTwoFactor = false;
    setQrCode(null);
    setQrPolling(false);
    setQrSessionGone(false);
    if (accountId) void cancelQrLogin({ accountId }).catch(() => {});
  };

  const handleQrStart = async () => {
    if (qrStarting) return;
    qrStarting = true;
    const requestId = ++qrRequestId;
    setError('');
    setStep('qr');
    setQrCode(null);
    setQrSessionGone(false);
    try {
      const result = await startQrLogin();
      if (!mounted || qrRequestId !== requestId) {
        void cancelQrLogin({ accountId: result.accountId }).catch(() => {});
        return;
      }
      qrAccount = result.accountId;
      setAuthToken(result.accountId);
      setQrCode(result);
      setQrPolling(true);
    } catch (err) {
      if (mounted && qrRequestId === requestId) {
        setError(err instanceof Error ? err.message : t('login_qr_error'));
      }
    } finally {
      if (qrRequestId === requestId) qrStarting = false;
    }
  };

  const handleQrBack = () => {
    qrStarting = false;
    qrRequestId++;
    cancelQrAttempt();
    setAuthToken('');
    setStep('phone');
    setError('');
  };

  const handlePhoneInput = (e: Event & { currentTarget: HTMLInputElement }) => {
    const formatted = formatPhone(e.currentTarget.value);
    setPhone(formatted);
    // A controlled input: put the formatted text back even when the signal did not change.
    if (e.currentTarget.value !== formatted) e.currentTarget.value = formatted;
  };

  const handlePhoneSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    setError('');

    const raw = stripPhone(phone());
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

  const handleCodeInput = (e: Event & { currentTarget: HTMLInputElement }) => {
    const val = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
    setCode(val);
    if (e.currentTarget.value !== val) e.currentTarget.value = val;
  };

  const handleCodeSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    setError('');

    if (!code().trim()) {
      setError(t('login_code_error'));
      return;
    }

    try {
      setSubmitting(true);
      setLoading(true);
      const user = await verifyCode({ token: authToken(), code: code() });
      addAccount(authToken(), user);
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

  const handlePasswordSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    setError('');

    if (!password().trim()) {
      setError(t('login_2fa_error'));
      return;
    }

    const qrPasswordAttempt = qrTwoFactor;
    const accountId = authToken();
    try {
      setSubmitting(true);
      setLoading(true);
      const user = qrPasswordAttempt
        ? await checkQrPassword({ accountId, password: password() })
        : await checkPassword({ accountId, password: password() });
      if (qrPasswordAttempt && (!mounted || qrAccount !== accountId)) return;
      if (qrPasswordAttempt) {
        qrAccount = null;
        qrTwoFactor = false;
      }
      addAccount(accountId, user);
      setUser(user);
    } catch (err) {
      if (mounted) setError(err instanceof Error ? err.message : t('login_2fa_wrong'));
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (step() === '2fa') {
      if (qrTwoFactor) {
        handleQrBack();
      } else {
        setStep('code');
      }
      setPassword('');
    } else if (step() === 'code') {
      setStep('phone');
      setCode('');
      setAuthToken('');
    }
    setError('');
  };

  const qrVisible = () => {
    const qr = qrCode();
    return qr && !qrSessionGone() && qr.expiresAt * 1000 > now() ? qr : null;
  };

  createEffect(() => props.dialog === true, (dialog) => {
    if (!dialog) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting()) props.onCancel?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <div
      class={props.dialog ? 'login-container login-dialog' : 'login-container'}
      role={props.dialog ? 'dialog' : undefined}
      aria-modal={props.dialog ? 'true' : undefined}
      aria-label={props.dialog ? 'Telegram' : undefined}
    >
      {/* Back button — only when cancellable (adding an account). Pinned to the top so it
          stays reachable even while the keyboard covers the Cancel button in the card. */}
      <Show when={props.onCancel && !props.dialog}>
        <button class="login-back-button" onClick={() => props.onCancel?.()} disabled={submitting()} aria-label={t('cancel')} title={t('cancel')}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </button>
      </Show>
      <Show when={!props.dialog}><LanguagePicker /></Show>

      <div class="login-card">
        <Show
          when={props.dialog}
          fallback={
            <>
              <div class="login-logo-container">
                <img src="/vasyapp.svg" alt="Vasyapp Logo" class="login-logo" />
              </div>
              <h1 class="login-title">Vasyapp</h1>
            </>
          }
        >
          <button type="button" class="login-dialog-close" onClick={() => props.onCancel?.()} disabled={submitting()} aria-label={t('cancel')} title={t('cancel')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          <div class="login-logo-container"><ServiceIcon kind="telegram" size={56} /></div>
          <h1 class="login-title login-dialog-title">Telegram</h1>
        </Show>

        <Switch>
          <Match when={step() === 'phone'}>
            <form onSubmit={handlePhoneSubmit} class="login-form">
              <p class="login-subtitle">{t('login_title')}</p>
              <input
                ref={focusOnMount}
                type="tel"
                class="login-input"
                placeholder={t('login_phone_placeholder')}
                value={phone()}
                onInput={handlePhoneInput}
                disabled={submitting()}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
              <Show when={error()}><div class="login-error">{error()}</div></Show>
              <button type="submit" class="login-button" disabled={submitting()}>
                {submitting() ? t('login_sending') : t('login_continue')}
              </button>
              <button type="button" class="login-button-secondary" onClick={() => void handleQrStart()} disabled={submitting()}>{t('login_qr_button')}</button>
              <Show when={props.onCancel && !props.dialog}>
                <button type="button" class="login-button-secondary" onClick={() => props.onCancel?.()} disabled={submitting()}>{t('cancel')}</button>
              </Show>
            </form>
          </Match>

          <Match when={step() === 'qr'}>
            <div class="login-form">
              <p class="login-subtitle">{t('login_qr_title')}</p>
              <Show
                when={qrVisible()}
                fallback={<div class="login-qr-wait" role="status">{qrCode() ? t('login_qr_refreshing') : t('loading')}</div>}
              >
                {(qr) => <div class="login-qr-code"><QrCode value={qr().url} size={220} level="M" marginSize={2} /></div>}
              </Show>
              <Show when={qrCode()}><p class="login-qr-hint">{t('login_qr_instructions')}</p></Show>
              <Show when={error()}>
                <div class="login-error" role="alert">{error()}</div>
                <button type="button" class="login-button" onClick={() => {
                  if (qrCode() && !qrSessionGone()) {
                    setError('');
                    setQrPolling(true);
                  } else {
                    cancelQrAttempt();
                    void handleQrStart();
                  }
                }}>{t('login_qr_retry')}</button>
              </Show>
              <button type="button" class="login-button-secondary" onClick={handleQrBack}>{t('login_qr_use_phone')}</button>
            </div>
          </Match>

          <Match when={step() === 'code'}>
            <form onSubmit={handleCodeSubmit} class="login-form">
              <p class="login-subtitle">{t('login_code_sent')}<br /><strong>{phone()}</strong></p>
              <input
                ref={focusOnMount}
                type="text"
                class="login-input login-input-code"
                placeholder={t('login_code_placeholder')}
                value={code()}
                onInput={handleCodeInput}
                disabled={submitting()}
                inputmode="numeric"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
              <Show when={error()}><div class="login-error">{error()}</div></Show>
              <button type="submit" class="login-button" disabled={submitting()}>
                {submitting() ? t('login_checking') : t('login_sign_in')}
              </button>
              <button type="button" class="login-button-secondary" onClick={handleBack} disabled={submitting()}>{t('login_change_number')}</button>
            </form>
          </Match>

          <Match when={step() === '2fa'}>
            <form onSubmit={handlePasswordSubmit} class="login-form">
              <p class="login-subtitle">{t('login_2fa_title')}<br />{t('login_2fa_subtitle')}</p>
              <input
                ref={focusOnMount}
                type="password"
                class="login-input"
                placeholder={t('login_2fa_placeholder')}
                value={password()}
                onInput={(e) => setPassword(e.currentTarget.value)}
                disabled={submitting()}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
              <Show when={error()}><div class="login-error">{error()}</div></Show>
              <button type="submit" class="login-button" disabled={submitting()}>
                {submitting() ? t('login_checking') : t('login_2fa_confirm')}
              </button>
              <button type="button" class="login-button-secondary" onClick={handleBack} disabled={submitting()}>{t('back')}</button>
            </form>
          </Match>
        </Switch>
      </div>
    </div>
  );
};
