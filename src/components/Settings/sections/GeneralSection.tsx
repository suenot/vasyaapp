import { createSignal, For, onCleanup, Show } from 'solid-js';
import { getServerConfig } from '../../../transport';
import { t } from '../../../i18n';
import { useThemeStore, type ThemeSetting } from '../../../store/themeStore';
import { useSettingsStore } from '../../../store/settingsStore';
import { CompactChoice, fade, ToggleRow } from './controls';

type ThemeCard = { value: ThemeSetting; label: () => string; halves?: [string, string] };

const THEMES: ThemeCard[] = [
  { value: 'auto', label: () => t('theme_auto'), halves: ['blue', 'whatsapp'] },
  { value: 'system', label: () => t('system_default'), halves: ['light', 'dark'] },
  { value: 'light', label: () => t('light') },
  { value: 'dark', label: () => t('dark') },
  { value: 'blue', label: () => t('blue') },
  { value: 'whatsapp', label: () => t('theme_whatsapp') },
];

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const GeneralSection = () => {
  const theme = useThemeStore();
  const s = useSettingsStore();
  const actions = () => useSettingsStore.getState();
  const themeLabel = () => THEMES.find((x) => x.value === theme.themeSetting)?.label() ?? t('blue');

  // Local API server (desktop): off-by-default toggle + bearer token management
  const [tokenCopied, setTokenCopied] = createSignal(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(copiedTimer));
  const copyToken = () => {
    const token = s.localApiToken;
    if (!token) return;
    void navigator.clipboard.writeText(token);
    setTokenCopied(true);
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => setTokenCopied(false), 1500);
  };

  // Remote-server mode (desktop): embedded engine vs external vasya-server.
  // Switching restarts the app; per-mode account lists are swapped so coming
  // back to embedded restores today's accounts (logic in settingsStore).
  const [remoteBusy, setRemoteBusy] = createSignal(false);
  const [remoteError, setRemoteError] = createSignal<string | null>(null);
  const remoteServerUrl = getServerConfig()?.baseUrl ?? null;
  const toggleRemote = async (enabled: boolean) => {
    setRemoteBusy(true);
    setRemoteError(null);
    try {
      await actions().switchTransportMode(enabled ? 'remote' : 'embedded');
    } catch (err) {
      setRemoteError(err instanceof Error ? err.message : String(err));
      setRemoteBusy(false);
    }
  };

  return (
    <div class="settings-content">
      <h2>{t('general_settings')}</h2>

      <div class="settings-group">
        <h3>{t('appearance')}</h3>

        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('theme')}</div>
            <div class="settings-item-description">{themeLabel()}</div>
          </div>
        </div>

        <div class="theme-options">
          <For each={THEMES}>
            {(card) => (
              <label class={`theme-option ${theme.themeSetting === card.value ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="theme"
                  value={card.value}
                  checked={theme.themeSetting === card.value}
                  onChange={(e) => useThemeStore.getState().setThemeSetting(e.currentTarget.value as ThemeSetting)}
                />
                <Show when={card.halves} fallback={<div class={`theme-preview ${card.value}`}></div>}>
                  {(halves) => (
                    <div class="theme-preview system">
                      <div class={`theme-preview-half ${halves()[0]}`}></div>
                      <div class={`theme-preview-half ${halves()[1]}`}></div>
                    </div>
                  )}
                </Show>
                <span>{card.label()}</span>
              </label>
            )}
          </For>
        </div>
      </div>

      <div class="settings-group">
        <h3>{t('interface')}</h3>
        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('chat_density' as any)}</div>
          </div>
        </div>
        <div class="stt-provider-options" style={{ 'margin-top': '0', 'padding': '0 0 12px 0' }}>
          <CompactChoice name="chat-density" value="normal" current={s.chatDensity} label={t('density_normal' as any)} fontSize="14px" onSelect={() => actions().setChatDensity('normal')} />
          <CompactChoice name="chat-density" value="compact" current={s.chatDensity} label={t('density_compact' as any)} fontSize="14px" onSelect={() => actions().setChatDensity('compact')} />
          <CompactChoice name="chat-density" value="very-compact" current={s.chatDensity} label={t('density_very_compact' as any)} fontSize="14px" onSelect={() => actions().setChatDensity('very-compact')} />
        </div>

        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('interface_scale')}</div>
            <div class="settings-item-description">{s.interfaceScale}%</div>
          </div>
        </div>
        <div class="interface-scale-slider" style={{ 'padding': '0 16px 12px' }}>
          <input
            type="range"
            min={50}
            max={200}
            step={10}
            value={s.interfaceScale}
            onInput={(e) => actions().setInterfaceScale(Number(e.currentTarget.value))}
            style={{ 'width': '100%' }}
          />
          <div style={{ 'display': 'flex', 'justify-content': 'space-between', 'font-size': '12px', 'color': 'var(--text-secondary)', 'margin-top': '4px' }}>
            <span>50%</span>
            <span style={{ 'cursor': 'pointer', 'text-decoration': 'underline' }} onClick={() => actions().setInterfaceScale(100)}>100%</span>
            <span>200%</span>
          </div>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('message_text_size')}</div>
          </div>
        </div>
        <div class="stt-provider-options" style={{ 'margin-top': '0', 'padding': '0 0 12px 0' }}>
          <CompactChoice name="text-size" value="small" current={s.messageTextSize} label={t('text_size_small' as any)} fontSize="13px" onSelect={() => actions().setMessageTextSize('small')} />
          <CompactChoice name="text-size" value="medium" current={s.messageTextSize} label={t('text_size_medium' as any)} fontSize="14px" onSelect={() => actions().setMessageTextSize('medium')} />
          <CompactChoice name="text-size" value="large" current={s.messageTextSize} label={t('text_size_large' as any)} fontSize="16px" onSelect={() => actions().setMessageTextSize('large')} />
        </div>

        <ToggleRow
          title={t('merge_split_messages' as any)}
          description={t('merge_split_messages_desc' as any)}
          checked={s.mergeMessages}
          onChange={(v) => actions().setMergeMessages(v)}
        />
      </div>

      <div class="settings-group">
        <h3>{t('notifications')}</h3>
        <ToggleRow title={t('notifications_enabled')} checked={s.notificationsEnabled} onChange={(v) => actions().setNotificationsEnabled(v)} />
        <ToggleRow
          title={t('notification_sound')}
          checked={s.notificationSound}
          disabled={!s.notificationsEnabled}
          style={fade(s.notificationsEnabled)}
          onChange={(v) => actions().setNotificationSound(v)}
        />
        <ToggleRow
          title={t('message_preview')}
          checked={s.messagePreview}
          disabled={!s.notificationsEnabled}
          style={fade(s.notificationsEnabled)}
          onChange={(v) => actions().setMessagePreview(v)}
        />
      </div>

      <div class="settings-group">
        <h3>{t('experimental' as any)}</h3>
        <ToggleRow
          title={t('experimental_calls' as any)}
          description={t('experimental_calls_desc' as any)}
          checked={s.experimentalCalls}
          onChange={(v) => actions().setExperimentalCalls(v)}
        />
      </div>

      <div class="settings-group">
        <h3>{t('local_api_title')}</h3>
        <ToggleRow
          title={t('local_api_toggle')}
          description={t('local_api_desc')}
          checked={s.localApiEnabled}
          disabled={s.localApiBusy}
          onChange={(v) => (v ? actions().startLocalApi() : actions().stopLocalApi())}
        />

        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('local_api_port')}</div>
            <div class="settings-item-description">{t('local_api_port_desc')}</div>
          </div>
          <input
            type="number"
            class="stt-language-select"
            style={{ 'width': '110px' }}
            min={1024}
            max={65535}
            value={s.localApiPort}
            disabled={s.localApiRunning || s.localApiBusy}
            onInput={(e) => actions().setLocalApiPort(Number(e.currentTarget.value))}
          />
        </div>

        <Show when={s.localApiToken}>
          <div class="settings-item" style={{ 'flex-wrap': 'wrap', 'gap': '8px' }}>
            <div class="settings-item-label" style={{ 'width': '100%' }}>
              <div class="settings-item-title">{t('local_api_token')}</div>
              <div class="settings-item-description">{t('local_api_token_desc')}</div>
            </div>
            <input
              type="text"
              readonly
              class="stt-language-select"
              style={{ 'flex': '1', 'min-width': '220px', 'font-family': 'monospace', 'font-size': '12px' }}
              value={s.localApiToken ?? ''}
              onFocus={(e) => e.currentTarget.select()}
              autocomplete="off"
              spellcheck={false}
            />
            <button class="stt-model-download-btn" onClick={copyToken}>
              {tokenCopied() ? t('local_api_copied') : t('local_api_copy')}
            </button>
            <Show when={s.localApiRunning}>
              <button
                class="stt-model-download-btn"
                disabled={s.localApiBusy}
                title={t('local_api_regenerate_desc')}
                onClick={() => actions().startLocalApi(true)}
              >
                {t('local_api_regenerate')}
              </button>
            </Show>
          </div>
        </Show>

        <Show when={s.localApiRunning}>
          <div class="stt-model-downloaded" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
            {t('local_api_running', { port: String(s.localApiPort) })}
          </div>
        </Show>
        <Show when={s.localApiError}>
          <div class="form-error" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
            {t('local_api_error')}: {s.localApiError}
          </div>
        </Show>
      </div>

      {/* Engine mode is a desktop choice; the web build is always remote. */}
      <Show when={isTauri}>
        <div class="settings-group">
          <h3>{t('remote_mode_title')}</h3>
          <ToggleRow
            title={t('remote_mode_toggle')}
            description={t('remote_mode_desc')}
            checked={s.transportMode === 'remote'}
            disabled={remoteBusy()}
            onChange={(v) => void toggleRemote(v)}
          />
          <Show when={s.transportMode === 'remote' && remoteServerUrl}>
            <div class="stt-model-downloaded" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
              {t('remote_mode_server')}: {remoteServerUrl}
            </div>
          </Show>
          <Show when={remoteError()}>
            <div class="form-error" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
              {t('remote_mode_error')}: {remoteError()}
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
};
