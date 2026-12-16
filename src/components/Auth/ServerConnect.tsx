import { useState } from 'react';
import { setServerConfig } from '../../transport';
import { useSettingsStore } from '../../store/settingsStore';
import { useTranslation } from '../../i18n';
import { LanguagePicker } from './LanguagePicker';
import './LoginForm.css';

/**
 * Web-only gate shown before anything else when no vasya-server connection
 * is configured. Two ways in: paste an access token directly (embedded-mode
 * VASYA_LOCAL_TOKEN or an existing JWT), or sign in with email + password
 * against the sync backend's /api/auth/login, which issues a JWT the API
 * accepts when both share JWT_SECRET.
 */
/** Hosted builds set VITE_VASYA_API_URL so the field pre-fills the public API
 * origin; desktop/dev builds leave it unset and keep the loopback default. */
const DEFAULT_SERVER_URL =
  (import.meta.env as Record<string, string | undefined>).VITE_VASYA_API_URL ??
  'http://127.0.0.1:8787';

export const ServerConnect = () => {
  const { t } = useTranslation();
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [method, setMethod] = useState<'token' | 'password'>('token');
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const baseUrl = serverUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(baseUrl)) {
      setError(t('server_err_url'));
      return;
    }

    setSubmitting(true);
    try {
      let bearer = token.trim();
      if (method === 'password') {
        const resp = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if (!resp.ok) {
          const data = await resp.json().catch(() => null);
          throw new Error(data?.error ?? t('server_err_login', { status: String(resp.status) }));
        }
        const data = await resp.json();
        if (typeof data?.token !== 'string') throw new Error(t('server_err_no_token'));
        bearer = data.token;
      }
      if (!bearer) {
        setError(t('server_err_enter_token'));
        return;
      }

      // Validate against an authenticated route before persisting.
      const check = await fetch(`${baseUrl}/api/v1/accounts`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (check.status === 401) throw new Error(t('server_err_rejected'));
      if (!check.ok) throw new Error(t('server_err_check', { status: String(check.status) }));

      setServerConfig({ baseUrl, token: bearer });
      // Full reload so every store and listener boots against the server.
      window.location.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // fetch() network failures surface as an unhelpful 'Failed to fetch'.
      setError(msg === 'Failed to fetch'
        ? t('server_err_unreachable')
        : msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="login-container">
      <LanguagePicker />

      <div class="login-card">
        <div class="login-logo-container">
          <img src="/vasyapp.svg" alt="Vasyapp Logo" class="login-logo" />
        </div>
        <h1 class="login-title">Vasyapp</h1>

        <form onSubmit={handleSubmit} class="login-form">
          <p class="login-subtitle">{t('server_connect_subtitle')}</p>
          <input
            type="url"
            dir="auto"
            class="login-input"
            placeholder={t('server_url_placeholder')}
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            disabled={submitting}
          />

          <div class="login-lang-selector" style={{ 'position': 'static', 'display': 'flex', 'gap': '8px' }}>
            <button
              type="button"
              class={method === 'token' ? 'login-button' : 'login-button-secondary'}
              onClick={() => setMethod('token')}
              disabled={submitting}
            >
              {t('server_method_token')}
            </button>
            <button
              type="button"
              class={method === 'password' ? 'login-button' : 'login-button-secondary'}
              onClick={() => setMethod('password')}
              disabled={submitting}
            >
              {t('server_method_password')}
            </button>
          </div>

          {method === 'token' ? (
            <input
              type="password"
              class="login-input"
              dir="auto"
              placeholder={t('server_token_placeholder')}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              disabled={submitting}
            />
          ) : (
            <>
              <input
                type="email"
                class="login-input"
                dir="auto"
                placeholder={t('server_email_placeholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
              <input
                type="password"
                class="login-input"
                placeholder={t('server_password_placeholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
            </>
          )}

          {error && <p class="login-error">{error}</p>}

          <button type="submit" class="login-button" disabled={submitting}>
            {submitting ? t('server_connecting') : t('server_connect')}
          </button>

          {/* Desktop escape hatch: this gate covers the whole UI, so the way
              back to the embedded engine must be available right here. */}
          {'__TAURI_INTERNALS__' in window && (
            <button
              type="button"
              class="login-button-secondary"
              disabled={submitting}
              onClick={() => {
                useSettingsStore.getState().switchTransportMode('embedded').catch((err) => {
                  setError(err instanceof Error ? err.message : String(err));
                });
              }}
            >
              {t('server_use_embedded')}
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
