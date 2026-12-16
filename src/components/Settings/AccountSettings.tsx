import { useState, useEffect } from 'react';
import { getServerConfig } from '../../transport';
import { ProfileSettings } from './ProfileSettings';
import { TranslationSettings } from './TranslationSettings';
import { AccountsSettings } from './AccountsSettings';
import { serviceInfo, serviceOf, type ServiceKind } from '../../services/accountServices';
import { removeAccountFromDevice } from '../../services/accountActions';
import { APP_VERSION, fetchServerVersion } from '../../version';
import { useAccountsStore } from '../../store/accountsStore';
import { useThemeStore, ThemeSetting } from '../../store/themeStore';
import { useDownloadStore } from '../../store/downloadStore';
import { useSttStore, SttProvider } from '../../store/sttStore';
import { useHotkeysStore } from '../../store/hotkeysStore';
import { useFolderStore, ChatTypeFilter, BUILTIN_TAB_IDS, TabEntry } from '../../store/folderStore';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation, useLanguageStore, LANGUAGES, languageName } from '../../i18n';

/** Speech recognition languages: the UI languages, with the code Whisper and Deepgram use for Norwegian. */
const STT_LANGUAGES = LANGUAGES.map((l) => (l.code === 'nb' ? 'no' : l.code));
import { useSettingsStore, StorageMode } from '../../store/settingsStore';
import { Icon, IconName } from '../UI/Icon';
import './AccountSettings.css';

interface AccountSettingsProps {
  onClose: () => void;
  initialSection?: SettingsSection;
  /** With the accounts section: open that network's add form at once. */
  initialAdd?: ServiceKind;
}

type SettingsSection = 'accounts' | 'translation' | 'general' | 'privacy' | 'data' | 'downloads' | 'stt' | 'hotkeys' | 'folders' | 'devices' | 'language' | 'storage';

/** Sortable drag-handle tab row */
const SortableTabItem = ({ tab, label, icon, isBuiltin, onToggle, onDelete }: {
  tab: TabEntry;
  label: string;
  icon?: string;
  isBuiltin: boolean;
  onToggle: (visible: boolean) => void;
  onDelete?: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tab.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} class="settings-item sortable-tab-item">
      <div class="drag-handle" {...attributes} {...listeners}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="8" y1="6" x2="16" y2="6" /><line x1="8" y1="12" x2="16" y2="12" /><line x1="8" y1="18" x2="16" y2="18" />
        </svg>
      </div>
      <label class="tab-toggle-label">
        <input
          type="checkbox"
          checked={tab.visible}
          onChange={(e) => onToggle(e.target.checked)}
        />
        {icon && <Icon name={icon} size={18} class="filter-icon" style={{ 'opacity': 0.6 }} />}
        <span class="settings-item-title">{label}</span>
        {isBuiltin && <span class="tab-badge builtin">built-in</span>}
      </label>
      {onDelete && (
        <button class="icon-button delete-folder" style={{ 'color': '#e74c3c', 'margin-left': 'auto' }} onClick={onDelete}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
          </svg>
        </button>
      )}
    </div>
  );
};

/** Build versions at the foot of the Settings sidebar, so a screenshot maps to a release. */
const VersionLine = () => {
  const [server, setServer] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetchServerVersion().then((v) => { if (live) setServer(v); });
    return () => { live = false; };
  }, []);
  return (
    <div class="settings-version">
      <span dir="ltr">Vasyapp {APP_VERSION}</span>
      {server && <span dir="ltr">vasya-server {server}</span>}
    </div>
  );
};

export const AccountSettings = ({ onClose, initialSection = 'general', initialAdd }: AccountSettingsProps) => {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguageStore();
  const { getActiveAccount } = useAccountsStore();
  const [loggingOut, setLoggingOut] = useState(false);
  const { themeSetting, setThemeSetting } = useThemeStore();
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection);
  const [mobileContentOpen, setMobileContentOpen] = useState(initialSection !== 'general');
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  const { queued, active, completed, failed, activeItems, queuedItems } = useDownloadStore();
  const sttSettings = useSttStore((s) => s.settings);
  const sttLoading = useSttStore((s) => s.loading);
  const whisperModels = useSttStore((s) => s.whisperModels);
  const loadSttSettings = useSttStore((s) => s.loadSettings);
  const saveSttSettings = useSttStore((s) => s.saveSettings);
  const loadWhisperModels = useSttStore((s) => s.loadWhisperModels);
  const downloadModel = useSttStore((s) => s.downloadModel);
  const [downloadingModel, setDownloadingModel] = useState<string | null>(null);

  const { hotkeys, updateHotkey, resetDefaults } = useHotkeysStore();
  const [listeningForKey, setListeningForKey] = useState<string | null>(null);

  const folders = useFolderStore((s) => s.folders);
  const addFolder = useFolderStore((s) => s.addFolder);
  const deleteFolder = useFolderStore((s) => s.deleteFolder);
  const tabs = useFolderStore((s) => s.tabs);
  const setTabVisible = useFolderStore((s) => s.setTabVisible);
  const reorderTabs = useFolderStore((s) => s.reorderTabs);
  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [selectedChatTypes, setSelectedChatTypes] = useState<ChatTypeFilter[]>([]);
  const [selectedIcon, setSelectedIcon] = useState<string>('folder');

  const { folderLayout, setFolderLayout, chatDensity, setChatDensity, mergeMessages, setMergeMessages, interfaceScale, setInterfaceScale, notificationsEnabled, setNotificationsEnabled, notificationSound, setNotificationSound, messagePreview, setMessagePreview, messageTextSize, setMessageTextSize, experimentalCalls, setExperimentalCalls } = useSettingsStore();

  const folderIcons: IconName[] = [
    'folder', 'all', 'contacts', 'chats', 'favorites', 
    'bitcoin', 'ethereum', 'trending-up', 'hash', 'book', 
    'trophy', 'layers', 'archive'
  ];

  // Storage mode
  const { storageMode, backendUrl, backendApiKey, storageSwitching, storageError, setStorageMode } = useSettingsStore();

  // Local API server (desktop): off-by-default toggle + bearer token management
  const { localApiEnabled, localApiPort, localApiToken, localApiRunning, localApiBusy, localApiError, setLocalApiPort, startLocalApi, stopLocalApi } = useSettingsStore();
  const [localApiTokenCopied, setLocalApiTokenCopied] = useState(false);
  const handleCopyLocalApiToken = () => {
    if (!localApiToken) return;
    navigator.clipboard.writeText(localApiToken);
    setLocalApiTokenCopied(true);
    setTimeout(() => setLocalApiTokenCopied(false), 1500);
  };
  // Remote-server mode (desktop): embedded engine vs external vasya-server.
  // Switching restarts the app; per-mode account lists are swapped so coming
  // back to embedded restores today's accounts (logic in settingsStore).
  const { transportMode, switchTransportMode } = useSettingsStore();
  const [remoteModeBusy, setRemoteModeBusy] = useState(false);
  const [remoteModeError, setRemoteModeError] = useState<string | null>(null);
  const remoteServerUrl = getServerConfig()?.baseUrl ?? null;
  const handleRemoteModeToggle = async (enabled: boolean) => {
    setRemoteModeBusy(true);
    setRemoteModeError(null);
    try {
      await switchTransportMode(enabled ? 'remote' : 'embedded');
    } catch (err) {
      setRemoteModeError(err instanceof Error ? err.message : String(err));
      setRemoteModeBusy(false);
    }
  };

  const [tempBackendUrl, setTempBackendUrl] = useState(backendUrl);
  const [tempApiKey, setTempApiKey] = useState(backendApiKey);
  const [tempStorageMode, setTempStorageMode] = useState<StorageMode>(storageMode);
  const [urlValidationError, setUrlValidationError] = useState<string | null>(null);
  // Backend user account (per-user sync isolation): login/register issues a JWT
  // that is used as the Bearer token instead of the legacy shared API key.
  const [backendEmail, setBackendEmail] = useState('');
  const [backendPassword, setBackendPassword] = useState('');
  const [backendAuthBusy, setBackendAuthBusy] = useState(false);
  const [backendAuthMessage, setBackendAuthMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const backendAuth = async (mode: 'login' | 'register') => {
    const base = tempBackendUrl.trim().replace(/\/+$/, '');
    if (!base) {
      setBackendAuthMessage({ ok: false, text: t('storage_backend_url_placeholder' as any) });
      return;
    }
    setBackendAuthBusy(true);
    setBackendAuthMessage(null);
    try {
      const res = await fetch(`${base}/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: backendEmail.trim(), password: backendPassword }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBackendAuthMessage({ ok: false, text: body?.error || `HTTP ${res.status}` });
        return;
      }
      if (body?.token) {
        setTempApiKey(body.token);
        setBackendPassword('');
        setBackendAuthMessage({ ok: true, text: t('backend_auth_token_filled' as any) });
      } else {
        setBackendAuthMessage({ ok: false, text: t('server_err_no_token') });
      }
    } catch (err) {
      setBackendAuthMessage({ ok: false, text: String(err) });
    } finally {
      setBackendAuthBusy(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'stt') {
      loadSttSettings();
      loadWhisperModels();
    }
  }, [activeSection, loadSttSettings, loadWhisperModels]);
  const activeAccount = getActiveAccount();

  useEffect(() => {
    if (!listeningForKey) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const keys: string[] = [];
      if (e.metaKey) keys.push('Meta');
      if (e.ctrlKey) keys.push('Ctrl');
      if (e.altKey) keys.push('Alt');
      if (e.shiftKey) keys.push('Shift');

      if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return;

      keys.push(e.key);
      updateHotkey(listeningForKey, keys);
      setListeningForKey(null);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listeningForKey, updateHotkey]);

  const handleThemeChange = (newTheme: ThemeSetting) => {
    setThemeSetting(newTheme);
  };

  const handleLogout = async () => {
    const account = getActiveAccount();
    if (!account || loggingOut) return;

    if (!window.confirm(t(serviceInfo(serviceOf(account)).removeConfirmKey, { name: account.userInfo.first_name }))) return;

    setLoggingOut(true);
    try {
      await removeAccountFromDevice(account);
      onClose();
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setLoggingOut(false);
    }
  };

  const renderGeneralSettings = () => (
    <div class="settings-content">
      <h2>{t('general_settings')}</h2>

      <div class="settings-group">
        <h3>{t('appearance')}</h3>

        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('theme')}</div>
            <div class="settings-item-description">
            {themeSetting === 'auto' ? t('theme_auto') : themeSetting === 'system' ? t('system_default') : themeSetting === 'light' ? t('light') : themeSetting === 'dark' ? t('dark') : themeSetting === 'whatsapp' ? t('theme_whatsapp') : t('blue')}
            </div>
          </div>
        </div>

        <div class="theme-options">
          <label class={`theme-option ${themeSetting === 'auto' ? 'active' : ''}`}>
            <input type="radio" name="theme" value="auto" checked={themeSetting === 'auto'} onChange={(e) => handleThemeChange(e.target.value as ThemeSetting)} />
            <div class="theme-preview system">
              <div class="theme-preview-half blue"></div>
              <div class="theme-preview-half whatsapp"></div>
            </div>
            <span>{t('theme_auto')}</span>
          </label>

          <label class={`theme-option ${themeSetting === 'system' ? 'active' : ''}`}>
            <input type="radio" name="theme" value="system" checked={themeSetting === 'system'} onChange={(e) => handleThemeChange(e.target.value as ThemeSetting)} />
            <div class="theme-preview system">
              <div class="theme-preview-half light"></div>
              <div class="theme-preview-half dark"></div>
            </div>
            <span>{t('system_default')}</span>
          </label>

          <label class={`theme-option ${themeSetting === 'light' ? 'active' : ''}`}>
            <input type="radio" name="theme" value="light" checked={themeSetting === 'light'} onChange={(e) => handleThemeChange(e.target.value as ThemeSetting)} />
            <div class="theme-preview light"></div>
            <span>{t('light')}</span>
          </label>

          <label class={`theme-option ${themeSetting === 'dark' ? 'active' : ''}`}>
            <input type="radio" name="theme" value="dark" checked={themeSetting === 'dark'} onChange={(e) => handleThemeChange(e.target.value as ThemeSetting)} />
            <div class="theme-preview dark"></div>
            <span>{t('dark')}</span>
          </label>

          <label class={`theme-option ${themeSetting === 'blue' ? 'active' : ''}`}>
            <input type="radio" name="theme" value="blue" checked={themeSetting === 'blue'} onChange={(e) => handleThemeChange(e.target.value as ThemeSetting)} />
            <div class="theme-preview blue"></div>
            <span>{t('blue')}</span>
          </label>

          <label class={`theme-option ${themeSetting === 'whatsapp' ? 'active' : ''}`}>
            <input type="radio" name="theme" value="whatsapp" checked={themeSetting === 'whatsapp'} onChange={(e) => handleThemeChange(e.target.value as ThemeSetting)} />
            <div class="theme-preview whatsapp"></div>
            <span>{t('theme_whatsapp')}</span>
          </label>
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
          <label class={`stt-provider-option ${chatDensity === 'normal' ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
            <input type="radio" name="chat-density" value="normal" checked={chatDensity === 'normal'} onChange={() => setChatDensity('normal')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name" style={{ 'font-size': '14px' }}>{t('density_normal' as any)}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${chatDensity === 'compact' ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
            <input type="radio" name="chat-density" value="compact" checked={chatDensity === 'compact'} onChange={() => setChatDensity('compact')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name" style={{ 'font-size': '14px' }}>{t('density_compact' as any)}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${chatDensity === 'very-compact' ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
            <input type="radio" name="chat-density" value="very-compact" checked={chatDensity === 'very-compact'} onChange={() => setChatDensity('very-compact')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name" style={{ 'font-size': '14px' }}>{t('density_very_compact' as any)}</div>
            </div>
          </label>
        </div>

        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('interface_scale')}</div>
            <div class="settings-item-description">{interfaceScale}%</div>
          </div>
        </div>
        <div class="interface-scale-slider" style={{ 'padding': '0 16px 12px' }}>
          <input
            type="range"
            min={50}
            max={200}
            step={10}
            value={interfaceScale}
            onChange={(e) => setInterfaceScale(Number(e.target.value))}
            style={{ 'width': '100%' }}
          />
          <div style={{ 'display': 'flex', 'justify-content': 'space-between', 'font-size': '12px', 'color': 'var(--text-secondary)', 'margin-top': '4px' }}>
            <span>50%</span>
            <span
              style={{ 'cursor': 'pointer', 'text-decoration': 'underline' }}
              onClick={() => setInterfaceScale(100)}
            >100%</span>
            <span>200%</span>
          </div>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('message_text_size')}</div>
          </div>
        </div>
        <div class="stt-provider-options" style={{ 'margin-top': '0', 'padding': '0 0 12px 0' }}>
          <label class={`stt-provider-option ${messageTextSize === 'small' ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
            <input type="radio" name="text-size" value="small" checked={messageTextSize === 'small'} onChange={() => setMessageTextSize('small')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name" style={{ 'font-size': '13px' }}>{t('text_size_small' as any)}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${messageTextSize === 'medium' ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
            <input type="radio" name="text-size" value="medium" checked={messageTextSize === 'medium'} onChange={() => setMessageTextSize('medium')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name" style={{ 'font-size': '14px' }}>{t('text_size_medium' as any)}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${messageTextSize === 'large' ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
            <input type="radio" name="text-size" value="large" checked={messageTextSize === 'large'} onChange={() => setMessageTextSize('large')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name" style={{ 'font-size': '16px' }}>{t('text_size_large' as any)}</div>
            </div>
          </label>
        </div>

        <div class="settings-item toggle">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('merge_split_messages' as any)}</div>
            <div class="settings-item-description">{t('merge_split_messages_desc' as any)}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" checked={mergeMessages} onChange={(e) => setMergeMessages(e.target.checked)} />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-group">
        <h3>{t('notifications')}</h3>
        <div class="settings-item toggle">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('notifications_enabled')}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" checked={notificationsEnabled} onChange={(e) => setNotificationsEnabled(e.target.checked)} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="settings-item toggle" style={{ 'opacity': notificationsEnabled ? 1 : 0.4 }}>
          <div class="settings-item-label">
            <div class="settings-item-title">{t('notification_sound')}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" checked={notificationSound} disabled={!notificationsEnabled} onChange={(e) => setNotificationSound(e.target.checked)} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="settings-item toggle" style={{ 'opacity': notificationsEnabled ? 1 : 0.4 }}>
          <div class="settings-item-label">
            <div class="settings-item-title">{t('message_preview')}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" checked={messagePreview} disabled={!notificationsEnabled} onChange={(e) => setMessagePreview(e.target.checked)} />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-group">
        <h3>{t('experimental' as any)}</h3>
        <div class="settings-item toggle">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('experimental_calls' as any)}</div>
            <div class="settings-item-description">{t('experimental_calls_desc' as any)}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" checked={experimentalCalls} onChange={(e) => setExperimentalCalls(e.target.checked)} />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-group">
        <h3>{t('local_api_title')}</h3>
        <div class="settings-item toggle">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('local_api_toggle')}</div>
            <div class="settings-item-description">{t('local_api_desc')}</div>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              checked={localApiEnabled}
              disabled={localApiBusy}
              onChange={(e) => (e.target.checked ? startLocalApi() : stopLocalApi())}
            />
            <span class="toggle-slider"></span>
          </label>
        </div>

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
            value={localApiPort}
            disabled={localApiRunning || localApiBusy}
            onChange={(e) => setLocalApiPort(Number(e.target.value))}
          />
        </div>

        {localApiToken && (
          <div class="settings-item" style={{ 'flex-wrap': 'wrap', 'gap': '8px' }}>
            <div class="settings-item-label" style={{ 'width': '100%' }}>
              <div class="settings-item-title">{t('local_api_token')}</div>
              <div class="settings-item-description">{t('local_api_token_desc')}</div>
            </div>
            <input
              type="text"
              readOnly
              class="stt-language-select"
              style={{ 'flex': 1, 'min-width': '220px', 'font-family': 'monospace', 'font-size': '12px' }}
              value={localApiToken}
              onFocus={(e) => e.target.select()}
              autocomplete="off"
              spellcheck={false}
            />
            <button class="stt-model-download-btn" onClick={handleCopyLocalApiToken}>
              {localApiTokenCopied ? t('local_api_copied') : t('local_api_copy')}
            </button>
            {localApiRunning && (
              <button
                class="stt-model-download-btn"
                disabled={localApiBusy}
                title={t('local_api_regenerate_desc')}
                onClick={() => startLocalApi(true)}
              >
                {t('local_api_regenerate')}
              </button>
            )}
          </div>
        )}

        {localApiRunning && (
          <div class="stt-model-downloaded" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
            {t('local_api_running', { port: String(localApiPort) })}
          </div>
        )}
        {localApiError && (
          <div class="form-error" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
            {t('local_api_error')}: {localApiError}
          </div>
        )}
      </div>

      {/* Engine mode is a desktop choice; the web build is always remote. */}
      {'__TAURI_INTERNALS__' in window && (
      <div class="settings-group">
        <h3>{t('remote_mode_title')}</h3>
        <div class="settings-item toggle">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('remote_mode_toggle')}</div>
            <div class="settings-item-description">{t('remote_mode_desc')}</div>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              checked={transportMode === 'remote'}
              disabled={remoteModeBusy}
              onChange={(e) => handleRemoteModeToggle(e.target.checked)}
            />
            <span class="toggle-slider"></span>
          </label>
        </div>
        {transportMode === 'remote' && remoteServerUrl && (
          <div class="stt-model-downloaded" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
            {t('remote_mode_server')}: {remoteServerUrl}
          </div>
        )}
        {remoteModeError && (
          <div class="form-error" style={{ 'padding': '4px 16px', 'font-size': '13px' }}>
            {t('remote_mode_error')}: {remoteModeError}
          </div>
        )}
      </div>
      )}
    </div>
  );

  const renderPrivacySettings = () => (
    <div class="settings-content">
      <h2>{t('privacy_security')}</h2>
      <div class="settings-group">
        <h3>{t('privacy')}</h3>
        <div class="settings-item clickable">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('phone_number')}</div>
            <div class="settings-item-description">{t('my_contacts')}</div>
          </div>
          <div class="settings-item-arrow">›</div>
        </div>
        <div class="settings-item clickable">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('last_seen')}</div>
            <div class="settings-item-description">{t('everybody')}</div>
          </div>
          <div class="settings-item-arrow">›</div>
        </div>
        <div class="settings-item clickable">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('profile_photo')}</div>
            <div class="settings-item-description">{t('everybody')}</div>
          </div>
          <div class="settings-item-arrow">›</div>
        </div>
      </div>
      <div class="settings-group">
        <h3>{t('security')}</h3>
        <div class="settings-item clickable">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('active_sessions')}</div>
          </div>
          <div class="settings-item-arrow">›</div>
        </div>
        <div class="settings-item toggle">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('two_step_verification')}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>
  );

  const renderDataSettings = () => (
    <div class="settings-content">
      <h2>{t('data_storage')}</h2>
      <div class="settings-group">
        <h3>{t('storage_usage')}</h3>
        <div class="settings-item clickable">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('manage_storage')}</div>
            <div class="settings-item-description">{t('clear_cache')}</div>
          </div>
          <div class="settings-item-arrow">›</div>
        </div>
        <div class="settings-item clickable">
          <div class="settings-item-label">
            <div class="settings-item-title">{t('network_usage')}</div>
          </div>
          <div class="settings-item-arrow">›</div>
        </div>
      </div>
      <div class="settings-group">
        <h3>{t('auto_media_download')}</h3>
        <div class="settings-item toggle">
          <div class="settings-item-label"><div class="settings-item-title">{t('photos')}</div></div>
          <label class="toggle-switch"><input type="checkbox" defaultChecked /><span class="toggle-slider"></span></label>
        </div>
        <div class="settings-item toggle">
          <div class="settings-item-label"><div class="settings-item-title">{t('videos')}</div></div>
          <label class="toggle-switch"><input type="checkbox" /><span class="toggle-slider"></span></label>
        </div>
        <div class="settings-item toggle">
          <div class="settings-item-label"><div class="settings-item-title">{t('files')}</div></div>
          <label class="toggle-switch"><input type="checkbox" /><span class="toggle-slider"></span></label>
        </div>
      </div>
    </div>
  );

  const renderDownloadsSettings = () => {
    const total = active + queued;
    return (
      <div class="settings-content">
        <h2>{t('downloads')}</h2>
        <div class="settings-group">
          <h3>{t('status')}</h3>
          <div class="downloads-stats-grid">
            <div class="downloads-stat-card">
              <span class="downloads-stat-value stat-active">{active}</span>
              <span class="downloads-stat-label">{t('active')}</span>
            </div>
            <div class="downloads-stat-card">
              <span class="downloads-stat-value stat-queued">{queued}</span>
              <span class="downloads-stat-label">{t('queued')}</span>
            </div>
            <div class="downloads-stat-card">
              <span class="downloads-stat-value stat-done">{completed}</span>
              <span class="downloads-stat-label">{t('completed')}</span>
            </div>
            {failed > 0 && (
              <div class="downloads-stat-card">
                <span class="downloads-stat-value stat-failed">{failed}</span>
                <span class="downloads-stat-label">{t('failed')}</span>
              </div>
            )}
          </div>
        </div>

        {activeItems.length > 0 && (
          <div class="settings-group">
            <h3>{t('downloading')}</h3>
            {activeItems.map((item) => (
              <div key={`${item.chatId}_${item.messageId}`} class="settings-item">
                <div class="settings-item-label">
                  <div class="settings-item-title downloads-item-active">
                    <div class="download-item-spinner" />
                    Chat {item.chatId} / msg {item.messageId}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {queuedItems.length > 0 && (
          <div class="settings-group">
            <h3>{t('queue')} ({queued})</h3>
            {queuedItems.map((item) => (
              <div key={`${item.chatId}_${item.messageId}`} class="settings-item">
                <div class="settings-item-label">
                  <div class="settings-item-title downloads-item-queued">
                    <div class="download-item-dot" />
                    Chat {item.chatId} / msg {item.messageId}
                  </div>
                </div>
              </div>
            ))}
            {queued > 20 && (
              <div class="settings-item">
                <div class="settings-item-label">
                  <div class="settings-item-description">+{queued - 20} more in queue</div>
                </div>
              </div>
            )}
          </div>
        )}

        {total === 0 && completed === 0 && (
          <p class="settings-placeholder">{t('no_downloads')}</p>
        )}
        {total === 0 && completed > 0 && (
          <p class="settings-placeholder">{t('all_downloads_completed')}</p>
        )}
      </div>
    );
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  };

  const handleDownloadModel = async (name: string) => {
    setDownloadingModel(name);
    try {
      await downloadModel(name);
    } catch {
      // error logged in store
    } finally {
      setDownloadingModel(null);
    }
  };

  const renderSttSettings = () => (
    <div class="settings-content">
      <h2>{t('voice_stt')}</h2>
      <div class="settings-group">
        <h3>{t('provider')}</h3>
        <div class="stt-provider-options">
          <label class={`stt-provider-option ${sttSettings.provider === 'deepgram' ? 'active' : ''}`}>
            <input type="radio" name="stt-provider" value="deepgram" checked={sttSettings.provider === 'deepgram'} onChange={() => saveSttSettings({ provider: 'deepgram' as SttProvider })} />
            <div class="stt-provider-info">
              <div class="stt-provider-name">{t('deepgram_cloud')}</div>
              <div class="stt-provider-desc">{t('deepgram_desc')}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${sttSettings.provider === 'local_whisper' ? 'active' : ''}`}>
            <input type="radio" name="stt-provider" value="local_whisper" checked={sttSettings.provider === 'local_whisper'} onChange={() => saveSttSettings({ provider: 'local_whisper' as SttProvider })} />
            <div class="stt-provider-info">
              <div class="stt-provider-name">{t('whisper_local')}</div>
              <div class="stt-provider-desc">{t('whisper_desc')}</div>
              <div class="stt-provider-warning">{t('whisper_warning')}</div>
            </div>
          </label>
        </div>
      </div>

      {sttSettings.provider === 'deepgram' && (
        <div class="settings-group">
          <h3>{t('deepgram_api_key')}</h3>
          <input
            type="password"
            class="stt-language-select"
            value={sttSettings.deepgram_api_key ?? ''}
            onChange={(e) => saveSttSettings({ deepgram_api_key: e.target.value || null })}
            placeholder={t('deepgram_api_key_placeholder')}
            autocomplete="off"
            spellcheck={false}
          />
          <p class="stt-provider-desc">{t('deepgram_api_key_help')}</p>
        </div>
      )}

      <div class="settings-group">
        <h3>{t('recognition_language')}</h3>
        <select class="stt-language-select" value={sttSettings.language} onChange={(e) => saveSttSettings({ language: e.target.value })} autocomplete="off">
          {STT_LANGUAGES.map((code) => ({ code, label: languageName(code, language) }))
            .sort((a, b) => a.label.localeCompare(b.label, language))
            .map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
          <option value="multi">{t('lang_auto')}</option>
        </select>
      </div>

      {sttSettings.provider === 'local_whisper' && (
        <div class="settings-group">
          <h3>{t('whisper_models')}</h3>
          <div class="stt-models-list">
            {whisperModels.map((model) => (
              <div key={model.name} class="stt-model-item">
                <div class="stt-model-info">
                  <div class="stt-model-name">
                    {model.name}
                    {sttSettings.whisper_model === model.name && (
                      <span class="stt-model-active"> {t('model_active')}</span>
                    )}
                  </div>
                  <div class="stt-model-size">
                    {model.downloaded && model.size ? formatSize(model.size) : (
                      model.name === 'tiny' ? '~75 MB' : model.name === 'base' ? '~142 MB' : '~466 MB'
                    )}
                  </div>
                </div>
                <div class="stt-model-actions">
                  {model.downloaded ? (
                    <>
                      <span class="stt-model-downloaded">{t('downloaded')}</span>
                      {sttSettings.whisper_model !== model.name && (
                        <button class="stt-model-select-btn" onClick={() => saveSttSettings({ whisper_model: model.name })}>{t('select')}</button>
                      )}
                    </>
                  ) : (
                    <button class="stt-model-download-btn" disabled={sttLoading || downloadingModel !== null} onClick={() => handleDownloadModel(model.name)}>
                      {downloadingModel === model.name ? t('downloading_model') : t('download')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderHotkeysSettings = () => {
    const categories = ['search', 'navigation', 'chat', 'folders', 'messages'] as const;
    const categoryKeys: Record<string, string> = {
      search: 'hotkey_category_search',
      navigation: 'hotkey_category_navigation',
      chat: 'hotkey_category_chat',
      folders: 'hotkey_category_folders',
      messages: 'hotkey_category_messages',
    };

    const formatKey = (k: string) => {
      const map: Record<string, string> = {
        Meta: navigator.platform.includes('Mac') ? '⌘' : 'Win',
        Ctrl: navigator.platform.includes('Mac') ? '⌃' : 'Ctrl',
        Alt: navigator.platform.includes('Mac') ? '⌥' : 'Alt',
        Shift: '⇧',
        ArrowUp: '↑',
        ArrowDown: '↓',
        ArrowLeft: '←',
        ArrowRight: '→',
        Escape: 'Esc',
        Tab: 'Tab',
        Enter: 'Enter',
        PageUp: 'PgUp',
        PageDown: 'PgDn',
        Home: 'Home',
        End: 'End',
      };
      return map[k] || k.toUpperCase();
    };

    return (
      <div class="settings-content">
        <div class="settings-header-row" style={{ 'display': 'flex', 'justify-content': 'space-between', 'align-items': 'center' }}>
          <h2>{t('hotkeys')}</h2>
          <button class="text-button" onClick={resetDefaults}>{t('reset_defaults')}</button>
        </div>
        {categories.map((cat) => {
          const catHotkeys = hotkeys.filter((h) => h.category === cat);
          if (catHotkeys.length === 0) return null;
          return (
            <div class="settings-group" key={cat}>
              <h3>{t(categoryKeys[cat] as any)}</h3>
              {catHotkeys.map((hotkey) => (
                <div
                  key={hotkey.id}
                  class={`settings-item ${hotkey.readonly ? '' : 'clickable'} ${listeningForKey === hotkey.id ? 'active-listening' : ''}`}
                  onClick={() => {
                    if (!hotkey.readonly) {
                      setListeningForKey(listeningForKey === hotkey.id ? null : hotkey.id);
                    }
                  }}
                >
                  <div class="settings-item-label">
                    <div class="settings-item-title">{t(hotkey.label as any)}</div>
                    <div class="settings-item-description">{t(hotkey.description as any)}</div>
                  </div>
                  <div class="settings-item-value hotkey-badge">
                    {listeningForKey === hotkey.id ? (
                      <span class="listening-text">{t('press_keys')}</span>
                    ) : (
                      <>
                        {hotkey.keys.map((k, i) => (
                          <span key={i}>
                            {i > 0 && ' + '}
                            <kbd>{formatKey(k)}</kbd>
                          </span>
                        ))}
                        {hotkey.readonly && (
                          <span class="hotkey-readonly-badge" style={{ 'margin-left': '8px', 'font-size': '11px', 'opacity': 0.5 }}>
                            {t('hotkey_readonly' as any)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  };

  const renderLanguageSettings = () => (
    <div class="settings-content">
      <h2>{t('language')}</h2>
      <div class="settings-group">
        {LANGUAGES.map(({ code, name }) => {
          const localName = languageName(code, language);
          return (
          <div
            key={code}
            class={`settings-item clickable ${code === language ? 'active-listening' : ''}`}
            onClick={() => { void setLanguage(code); }}
          >
            <div class="settings-item-label">
              <div class="settings-item-title" lang={code}>{name}</div>
              {localName !== name && <div class="settings-item-description">{localName}</div>}
            </div>
            {code === language && (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );

  const renderFoldersSettings = () => {
    const chatTypeOptions: { type: ChatTypeFilter; label: string }[] = [
      { type: 'contacts', label: t('filter_contacts') },
      { type: 'groups', label: t('chat_type_group') },
      { type: 'channels', label: t('chat_type_channel') },
      { type: 'bots', label: 'Bots' },
    ];

    const toggleChatType = (type: ChatTypeFilter) => {
      setSelectedChatTypes(prev =>
        prev.includes(type) ? prev.filter(ct => ct !== type) : [...prev, type]
      );
    };

    const handleCreateFolder = () => {
      if (!newFolderName.trim()) return;
      addFolder({
        name: newFolderName,
        icon: selectedIcon,
        includedChatTypes: selectedChatTypes,
        excludedChatTypes: [],
        includedChatIds: [],
        excludedChatIds: [],
      });
      setNewFolderName('');
      setSelectedChatTypes([]);
      setSelectedIcon('folder');
      setEditingFolderId(null);
    };

    const BUILTIN_LABELS: Record<string, string> = {
      all: 'all_chats',
      contacts: 'filter_contacts',
      chats: 'filter_chats',
      favorites: 'filter_favorites',
    };

    const getTabInfo = (tabId: string) => {
      const builtinLabel = BUILTIN_LABELS[tabId];
      if (builtinLabel) {
        const iconMap: Record<string, string> = {
          all: 'all',
          contacts: 'contacts',
          chats: 'chats',
          favorites: 'favorites',
        };
        return {
          label: t(builtinLabel as any) || tabId,
          icon: iconMap[tabId] || 'folder'
        };
      }
      const folder = folders.find(f => f.id === tabId);
      return {
        label: folder?.name ?? tabId,
        icon: folder?.icon ?? 'folder'
      };
    };

    const isBuiltin = (tabId: string): boolean =>
      (BUILTIN_TAB_IDS as readonly string[]).includes(tabId);

    // Sync: ensure all current tabs are present
    const folderIds = new Set(folders.map(f => f.id));
    const allValidIds = new Set([...BUILTIN_TAB_IDS, ...folderIds]);
    const currentTabs = tabs.filter(tab => allValidIds.has(tab.id));

    const handleDragEnd = (event: DragEndEvent) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        const oldIndex = currentTabs.findIndex(tab => tab.id === active.id);
        const newIndex = currentTabs.findIndex(tab => tab.id === over.id);
        if (oldIndex !== -1 && newIndex !== -1) {
          const newTabs = [...currentTabs];
          const [moved] = newTabs.splice(oldIndex, 1);
          newTabs.splice(newIndex, 0, moved);
          reorderTabs(newTabs.map(tab => tab.id));
        }
      }
    };

    return (
      <div class="settings-content">
        <h2>{t('nav_folders')}</h2>

        {/* Layout Selection */}
        <div class="settings-group">
          <h3>{t('folder_layout' as any)}</h3>
          <div class="stt-provider-options" style={{ 'margin-top': '12px' }}>
            <label class={`stt-provider-option ${folderLayout === 'horizontal' ? 'active' : ''}`}>
              <input type="radio" name="folder-layout" value="horizontal" checked={folderLayout === 'horizontal'} onChange={() => setFolderLayout('horizontal')} />
              <div class="stt-provider-info">
                <div class="stt-provider-name">{t('folder_layout_horizontal' as any)}</div>
              </div>
            </label>
            <label class={`stt-provider-option ${folderLayout === 'vertical' ? 'active' : ''}`}>
              <input type="radio" name="folder-layout" value="vertical" checked={folderLayout === 'vertical'} onChange={() => setFolderLayout('vertical')} />
              <div class="stt-provider-info">
                <div class="stt-provider-name">{t('folder_layout_vertical' as any)}</div>
              </div>
            </label>
          </div>
        </div>

        {/* Tab visibility & ordering */}
        <div class="settings-group">
          <h3>{t('tabs_order_title' as any) || 'Tabs'}</h3>
          <p class="settings-item-description" style={{ 'margin-bottom': '12px' }}>
            {t('tabs_order_desc' as any) || 'Drag to reorder, toggle to show/hide'}
          </p>

          <DndContext
            sensors={dndSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={currentTabs.map(tab => tab.id)} strategy={verticalListSortingStrategy}>
              <div class="folders-list">
                {currentTabs.map(tab => {
                  const info = getTabInfo(tab.id);
                  return (
                    <SortableTabItem
                      key={tab.id}
                      tab={tab}
                      label={info.label}
                      icon={info.icon}
                      isBuiltin={isBuiltin(tab.id)}
                      onToggle={(visible) => setTabVisible(tab.id, visible)}
                      onDelete={!isBuiltin(tab.id) ? () => {
                        if (confirm(t('delete_folder_confirm' as any))) {
                          deleteFolder(tab.id);
                        }
                      } : undefined}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        {/* Create new folder */}
        <div class="settings-group">
          <div class="settings-header-row" style={{ 'display': 'flex', 'justify-content': 'space-between', 'align-items': 'center', 'margin-bottom': '16px' }}>
            <h3>{t('folders_title')}</h3>
            {!editingFolderId && (
              <button class="text-button" onClick={() => setEditingFolderId('new')}>
                + {t('create_new_folder')}
              </button>
            )}
          </div>

          {editingFolderId === 'new' && (
            <div class="folder-edit-box">
              <div class="input-group">
                <label class="settings-item-title">{t('folder_name')}</label>
                <input
                  type="text"
                  class="stt-language-select"
                  style={{ 'margin': '8px 0 16px', 'width': '100%' }}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={t('folder_name')}
                  autoFocus
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck={false}
                />
              </div>

              <div class="input-group">
                <label class="settings-item-title">{t('choose_icon' as any)}</label>
                <div class="chat-type-chips" style={{ 'margin-top': '8px' }}>
                  {folderIcons.map(icon => (
                    <button
                      key={icon}
                      class={`type-chip icon-chip ${selectedIcon === icon ? 'active' : ''}`}
                      onClick={() => setSelectedIcon(icon)}
                      title={icon}
                    >
                      <Icon name={icon} size={20} />
                    </button>
                  ))}
                </div>
              </div>

              <div class="input-group">
                <label class="settings-item-title">{t('chat_types')}</label>
                <div class="chat-type-chips">
                  {chatTypeOptions.map(opt => (
                    <button
                      key={opt.type}
                      class={`type-chip ${selectedChatTypes.includes(opt.type) ? 'active' : ''}`}
                      onClick={() => toggleChatType(opt.type)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div class="folder-actions">
                <button class="settings-nav-item logout-button" style={{ 'display': 'inline-flex', 'padding': '8px 24px', 'width': 'auto' }} onClick={() => setEditingFolderId(null)}>{t('cancel')}</button>
                <button
                  class="stt-model-download-btn"
                  onClick={handleCreateFolder}
                  disabled={!newFolderName.trim()}
                >
                  {t('save_folder')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const handleStorageApply = async () => {
    setUrlValidationError(null);

    if (tempStorageMode === 'remote') {
      try {
        const parsed = new URL(tempBackendUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setUrlValidationError('URL must use http:// or https:// scheme');
          return;
        }
      } catch {
        setUrlValidationError('Please enter a valid URL (e.g. https://example.com)');
        return;
      }
    }

    try {
      await setStorageMode(tempStorageMode, tempStorageMode === 'remote' ? tempBackendUrl : undefined, tempStorageMode === 'remote' ? tempApiKey : undefined);
    } catch {
      // error stored in storageError
    }
  };

  const renderStorageSettings = () => (
    <div class="settings-content">
      <h2>{t('storage_mode_title' as any)}</h2>
      <p class="settings-item-description" style={{ 'margin-bottom': '16px' }}>
        {t('storage_mode_desc' as any)}
      </p>

      <div class="settings-group">
        <div class="stt-provider-options">
          <label class={`stt-provider-option ${tempStorageMode === 'local' ? 'active' : ''}`}>
            <input
              type="radio"
              name="storage-mode"
              value="local"
              checked={tempStorageMode === 'local'}
              onChange={() => setTempStorageMode('local')}
            />
            <div class="stt-provider-info">
              <div class="stt-provider-name">{t('storage_mode_local' as any)}</div>
              <div class="stt-provider-desc">{t('storage_mode_local_desc' as any)}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${tempStorageMode === 'remote' ? 'active' : ''}`}>
            <input
              type="radio"
              name="storage-mode"
              value="remote"
              checked={tempStorageMode === 'remote'}
              onChange={() => setTempStorageMode('remote')}
            />
            <div class="stt-provider-info">
              <div class="stt-provider-name">{t('storage_mode_remote' as any)}</div>
              <div class="stt-provider-desc">{t('storage_mode_remote_desc' as any)}</div>
            </div>
          </label>
        </div>
      </div>

      {tempStorageMode === 'remote' && (
        <>
          <div class="settings-group">
            <h3>{t('storage_backend_url' as any)}</h3>
            <input
              type="text"
              class="stt-language-select"
              style={{ 'width': '100%', 'margin': '8px 0' }}
              value={tempBackendUrl}
              onChange={(e) => setTempBackendUrl(e.target.value)}
              placeholder={t('storage_backend_url_placeholder' as any)}
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
            {urlValidationError && (
              <div class="form-error" style={{ 'margin-top': '4px', 'font-size': '13px' }}>
                {urlValidationError}
              </div>
            )}
            {!urlValidationError && tempBackendUrl.startsWith('http://') && (
              <div class="form-error" style={{ 'margin-top': '4px', 'font-size': '13px', 'color': '#e8a838' }}>
                Warning: this connection is not encrypted. Use https:// for production servers.
              </div>
            )}
          </div>
          <div class="settings-group">
            <h3>{t('storage_api_key' as any)}</h3>
            <input
              type="password"
              class="stt-language-select"
              style={{ 'width': '100%', 'margin': '8px 0' }}
              value={tempApiKey}
              onChange={(e) => setTempApiKey(e.target.value)}
              placeholder="Bearer token"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
          </div>
          <div class="settings-group">
            <h3>{t('backend_account' as any)}</h3>
            <p class="stt-provider-desc" style={{ 'margin-top': '4px' }}>{t('backend_account_desc' as any)}</p>
            <input
              type="email"
              class="stt-language-select"
              style={{ 'width': '100%', 'margin': '8px 0' }}
              value={backendEmail}
              onChange={(e) => setBackendEmail(e.target.value)}
              placeholder="email@example.com"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
            <input
              type="password"
              class="stt-language-select"
              style={{ 'width': '100%', 'margin': '8px 0' }}
              value={backendPassword}
              onChange={(e) => setBackendPassword(e.target.value)}
              placeholder={t('backend_password_placeholder' as any)}
              autocomplete="new-password"
            />
            <div style={{ 'display': 'flex', 'gap': '8px' }}>
              <button
                class="stt-model-download-btn"
                disabled={backendAuthBusy || !backendEmail.trim() || backendPassword.length < 8}
                onClick={() => backendAuth('login')}
              >
                {t('backend_sign_in' as any)}
              </button>
              <button
                class="stt-model-download-btn"
                disabled={backendAuthBusy || !backendEmail.trim() || backendPassword.length < 8}
                onClick={() => backendAuth('register')}
              >
                {t('backend_register' as any)}
              </button>
            </div>
            {backendAuthMessage && (
              <div
                class={backendAuthMessage.ok ? 'stt-model-downloaded' : 'form-error'}
                style={{ 'margin-top': '8px', 'font-size': '13px' }}
              >
                {backendAuthMessage.text}
              </div>
            )}
          </div>
        </>
      )}

      {storageError && (
        <div class="form-error" style={{ 'margin-bottom': '12px' }}>
          {t('storage_error' as any)}: {storageError}
        </div>
      )}

      <button
        class="stt-model-download-btn"
        onClick={handleStorageApply}
        disabled={storageSwitching}
        style={{ 'margin-top': '8px' }}
      >
        {storageSwitching ? t('storage_testing' as any) : t('storage_save' as any)}
      </button>

      {storageMode === tempStorageMode && !storageSwitching && !storageError && storageMode === 'remote' && (
        <span class="stt-model-downloaded" style={{ 'margin-left': '12px' }}>
          {t('storage_connected' as any)}
        </span>
      )}
    </div>
  );

  const renderContent = () => {
    switch (activeSection) {
      case 'general': return renderGeneralSettings();
      case 'privacy': return renderPrivacySettings();
      case 'data': return renderDataSettings();
      case 'downloads': return renderDownloadsSettings();
      case 'stt': return renderSttSettings();
      case 'translation': return <TranslationSettings />;
      case 'accounts': return <AccountsSettings onClose={onClose} initialAdd={initialAdd} />;
      case 'hotkeys': return renderHotkeysSettings();
      case 'language': return renderLanguageSettings();
      case 'folders': return renderFoldersSettings();
      case 'storage': return renderStorageSettings();
      case 'devices':
        return (<div class="settings-content"><h2>{t('nav_devices')}</h2><p class="settings-placeholder">{t('feature_in_dev')}</p></div>);
      default: return null;
    }
  };

  return (
    <>
      <div class="account-settings-overlay" onClick={onClose}>
        <div class={`account-settings ${mobileContentOpen ? 'mobile-content-open' : ''}`} onClick={(e) => e.stopPropagation()}>
          <aside class="settings-sidebar">
            <div class="settings-sidebar-header">
              <button class="icon-button" onClick={onClose} title={t('close')}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </button>
              <h2>{t('settings')}</h2>
            </div>

            <div class="settings-profile" onClick={() => setShowProfileEdit(true)} style={{ 'cursor': 'pointer' }}>
              <div class="settings-profile-avatar">
                {activeAccount?.userInfo?.first_name?.substring(0, 1)?.toUpperCase() || 'ME'}
              </div>
              <div class="settings-profile-info">
                <div class="settings-profile-name">{activeAccount?.userInfo?.first_name || 'User'}</div>
                <div class="settings-profile-phone">{activeAccount?.userInfo?.phone || ''}</div>
              </div>
            </div>

            <nav class="settings-nav">
              <button class={`settings-nav-item ${activeSection === 'accounts' ? 'active' : ''}`} onClick={() => { setActiveSection('accounts'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87" /><path d="M16 3.13a4 4 0 010 7.75" /></svg></span>
                {t('accounts_title')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'general' ? 'active' : ''}`} onClick={() => { setActiveSection('general'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="3"></circle>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                  </svg>
                </span>
                {t('nav_general')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'privacy' ? 'active' : ''}`} onClick={() => { setActiveSection('privacy'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                </span>
                {t('nav_privacy')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'data' ? 'active' : ''}`} onClick={() => { setActiveSection('data'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
                    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
                    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
                  </svg>
                </span>
                {t('nav_data')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'downloads' ? 'active' : ''}`} onClick={() => { setActiveSection('downloads'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </span>
                {t('nav_downloads')}
                {(active + queued > 0) && <span class="settings-nav-badge">{active + queued}</span>}
              </button>
              <button class={`settings-nav-item ${activeSection === 'translation' ? 'active' : ''}`} onClick={() => { setActiveSection('translation'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h12M9 3v2M5 5c1 5 4 8 8 10M13 5c-1 5-4 8-8 10M14 21l4-10 4 10M16 17h4" /></svg></span>
                {t('translation_title')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'stt' ? 'active' : ''}`} onClick={() => { setActiveSection('stt'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" /><path d="M19 10v2a7 7 0 01-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                </span>
                {t('nav_voice')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'hotkeys' ? 'active' : ''}`} onClick={() => { setActiveSection('hotkeys'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 6h18v12H3z"></path>
                    <path d="M7 10h.01"></path>
                    <path d="M11 10h.01"></path>
                    <path d="M15 10h.01"></path>
                    <path d="M7 14h.01"></path>
                    <path d="M11 14h.01"></path>
                    <path d="M15 14h.01"></path>
                  </svg>
                </span>
                {t('nav_hotkeys')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'folders' ? 'active' : ''}`} onClick={() => { setActiveSection('folders'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                  </svg>
                </span>
                {t('nav_folders')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'devices' ? 'active' : ''}`} onClick={() => { setActiveSection('devices'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect>
                    <line x1="12" y1="18" x2="12.01" y2="18"></line>
                  </svg>
                </span>
                {t('nav_devices')}
              </button>
              <button class={`settings-nav-item ${activeSection === 'storage' ? 'active' : ''}`} onClick={() => { setActiveSection('storage'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 7V4a2 2 0 0 1 2-2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3" />
                    <polyline points="14 2 14 8 20 8" />
                    <path d="M2 15h10" />
                    <path d="M9 18l3-3-3-3" />
                  </svg>
                </span>
                {t('nav_storage_mode' as any)}
              </button>
              <button class={`settings-nav-item ${activeSection === 'language' ? 'active' : ''}`} onClick={() => { setActiveSection('language'); setMobileContentOpen(true); }}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="2" y1="12" x2="22" y2="12"></line>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                  </svg>
                </span>
                {t('nav_language')}
              </button>
            </nav>

            <div class="settings-sidebar-footer">
              <button class="settings-nav-item logout-button" onClick={handleLogout} disabled={loggingOut}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                </span>
                {loggingOut ? t('logging_out') : t(serviceInfo(serviceOf(activeAccount ?? {})).removeKey)}
              </button>
              <VersionLine />
            </div>
          </aside>

          <main class="settings-main">
            <button class="settings-back-mobile" onClick={() => setMobileContentOpen(false)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>
            <button class="settings-close" onClick={onClose} title={t('close')} aria-label={t('close')}>✕</button>
            {renderContent()}
          </main>
        </div>
      </div>

      {showProfileEdit && <ProfileSettings onClose={() => setShowProfileEdit(false)} />}
    </>
  );
};
