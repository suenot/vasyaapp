import { createSignal, Show } from 'solid-js';
import { t } from '../../../i18n';
import { useSettingsStore, type StorageMode } from '../../../store/settingsStore';

export const StorageSection = () => {
  const s = useSettingsStore();
  const initial = useSettingsStore.getState();
  const [mode, setMode] = createSignal<StorageMode>(initial.storageMode);
  const [backendUrl, setBackendUrl] = createSignal(initial.backendUrl);
  const [apiKey, setApiKey] = createSignal(initial.backendApiKey);
  const [urlError, setUrlError] = createSignal<string | null>(null);
  // Backend user account (per-user sync isolation): login/register issues a JWT
  // that is used as the Bearer token instead of the legacy shared API key.
  const [email, setEmail] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [authBusy, setAuthBusy] = createSignal(false);
  const [authMessage, setAuthMessage] = createSignal<{ ok: boolean; text: string } | null>(null);
  const canAuth = () => !authBusy() && !!email().trim() && password().length >= 8;

  const backendAuth = async (kind: 'login' | 'register') => {
    const base = backendUrl().trim().replace(/\/+$/, '');
    if (!base) {
      setAuthMessage({ ok: false, text: t('storage_backend_url_placeholder' as any) });
      return;
    }
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      const res = await fetch(`${base}/api/auth/${kind}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email().trim(), password: password() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthMessage({ ok: false, text: body?.error || `HTTP ${res.status}` });
        return;
      }
      if (body?.token) {
        setApiKey(body.token);
        setPassword('');
        setAuthMessage({ ok: true, text: t('backend_auth_token_filled' as any) });
      } else {
        setAuthMessage({ ok: false, text: t('server_err_no_token') });
      }
    } catch (err) {
      setAuthMessage({ ok: false, text: String(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const apply = async () => {
    setUrlError(null);
    const remote = mode() === 'remote';
    if (remote) {
      try {
        const parsed = new URL(backendUrl());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setUrlError('URL must use http:// or https:// scheme');
          return;
        }
      } catch {
        setUrlError('Please enter a valid URL (e.g. https://example.com)');
        return;
      }
    }
    try {
      await useSettingsStore.getState().setStorageMode(mode(), remote ? backendUrl() : undefined, remote ? apiKey() : undefined);
    } catch {
      // error stored in storageError
    }
  };

  const option = (value: StorageMode, name: string, desc: string) => (
    <label class={`stt-provider-option ${mode() === value ? 'active' : ''}`}>
      <input type="radio" name="storage-mode" value={value} checked={mode() === value} onChange={() => setMode(value)} />
      <div class="stt-provider-info">
        <div class="stt-provider-name">{name}</div>
        <div class="stt-provider-desc">{desc}</div>
      </div>
    </label>
  );

  return (
    <div class="settings-content">
      <h2>{t('storage_mode_title' as any)}</h2>
      <p class="settings-item-description" style={{ 'margin-bottom': '16px' }}>
        {t('storage_mode_desc' as any)}
      </p>

      <div class="settings-group">
        <div class="stt-provider-options">
          {option('local', t('storage_mode_local' as any), t('storage_mode_local_desc' as any))}
          {option('remote', t('storage_mode_remote' as any), t('storage_mode_remote_desc' as any))}
        </div>
      </div>

      <Show when={mode() === 'remote'}>
        <div class="settings-group">
          <h3>{t('storage_backend_url' as any)}</h3>
          <input
            type="text"
            class="stt-language-select"
            style={{ 'width': '100%', 'margin': '8px 0' }}
            value={backendUrl()}
            onInput={(e) => setBackendUrl(e.currentTarget.value)}
            placeholder={t('storage_backend_url_placeholder' as any)}
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
          />
          <Show when={urlError()}>
            <div class="form-error" style={{ 'margin-top': '4px', 'font-size': '13px' }}>{urlError()}</div>
          </Show>
          <Show when={!urlError() && backendUrl().startsWith('http://')}>
            <div class="form-error" style={{ 'margin-top': '4px', 'font-size': '13px', 'color': '#e8a838' }}>
              Warning: this connection is not encrypted. Use https:// for production servers.
            </div>
          </Show>
        </div>
        <div class="settings-group">
          <h3>{t('storage_api_key' as any)}</h3>
          <input
            type="password"
            class="stt-language-select"
            style={{ 'width': '100%', 'margin': '8px 0' }}
            value={apiKey()}
            onInput={(e) => setApiKey(e.currentTarget.value)}
            placeholder="Bearer token"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
          />
        </div>
        <div class="settings-group">
          <h3>{t('backend_account' as any)}</h3>
          <p class="stt-provider-desc" style={{ 'margin-top': '4px' }}>{t('backend_account_desc' as any)}</p>
          <input
            type="email"
            class="stt-language-select"
            style={{ 'width': '100%', 'margin': '8px 0' }}
            value={email()}
            onInput={(e) => setEmail(e.currentTarget.value)}
            placeholder="email@example.com"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
          />
          <input
            type="password"
            class="stt-language-select"
            style={{ 'width': '100%', 'margin': '8px 0' }}
            value={password()}
            onInput={(e) => setPassword(e.currentTarget.value)}
            placeholder={t('backend_password_placeholder' as any)}
            autocomplete="new-password"
          />
          <div style={{ 'display': 'flex', 'gap': '8px' }}>
            <button class="stt-model-download-btn" disabled={!canAuth()} onClick={() => void backendAuth('login')}>
              {t('backend_sign_in' as any)}
            </button>
            <button class="stt-model-download-btn" disabled={!canAuth()} onClick={() => void backendAuth('register')}>
              {t('backend_register' as any)}
            </button>
          </div>
          <Show when={authMessage()}>
            {(msg) => (
              <div class={msg().ok ? 'stt-model-downloaded' : 'form-error'} style={{ 'margin-top': '8px', 'font-size': '13px' }}>
                {msg().text}
              </div>
            )}
          </Show>
        </div>
      </Show>

      <Show when={s.storageError}>
        <div class="form-error" style={{ 'margin-bottom': '12px' }}>
          {t('storage_error' as any)}: {s.storageError}
        </div>
      </Show>

      <button class="stt-model-download-btn" onClick={() => void apply()} disabled={s.storageSwitching} style={{ 'margin-top': '8px' }}>
        {s.storageSwitching ? t('storage_testing' as any) : t('storage_save' as any)}
      </button>

      <Show when={s.storageMode === mode() && !s.storageSwitching && !s.storageError && s.storageMode === 'remote'}>
        <span class="stt-model-downloaded" style={{ 'margin-left': '12px' }}>
          {t('storage_connected' as any)}
        </span>
      </Show>
    </div>
  );
};
