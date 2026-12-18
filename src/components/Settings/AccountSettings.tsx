import { createMemo, createSignal, For, Match, onCleanup, onSettled, Show, Switch } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { ProfileSettings } from './ProfileSettings';
import { TranslationSettings } from './TranslationSettings';
import { AccountsSettings } from './AccountsSettings';
import { serviceInfo, serviceOf, type ServiceKind } from '../../services/accountServices';
import { removeAccountFromDevice } from '../../services/accountActions';
import { APP_VERSION, fetchServerVersion } from '../../version';
import { useAccountsStore } from '../../store/accountsStore';
import { useDownloadStore } from '../../store/downloadStore';
import { t } from '../../i18n';
import { GeneralSection } from './sections/GeneralSection';
import { DataSection, DevicesSection, PrivacySection } from './sections/StaticSections';
import { DownloadsSection } from './sections/DownloadsSection';
import { SttSection } from './sections/SttSection';
import { HotkeysSection } from './sections/HotkeysSection';
import { LanguageSection } from './sections/LanguageSection';
import { FoldersSection } from './sections/FoldersSection';
import { StorageSection } from './sections/StorageSection';
import { AgentAccessSection } from './sections/AgentAccessSection';
import { agentToken } from '../../agent/client';
import './AccountSettings.css';

type SettingsSection = 'accounts' | 'translation' | 'general' | 'privacy' | 'data' | 'downloads' | 'stt' | 'hotkeys' | 'folders' | 'devices' | 'language' | 'storage' | 'agents';

interface AccountSettingsProps {
  onClose: () => void;
  initialSection?: SettingsSection;
  /** With the accounts section: open that network's add form at once. */
  initialAdd?: ServiceKind;
}

/** Sidebar entries in display order. */
const NAV: { id: SettingsSection; label: () => string; icon: () => JSX.Element }[] = [
  { id: 'accounts', label: () => t('accounts_title'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87" /><path d="M16 3.13a4 4 0 010 7.75" /></svg>
  ) },
  { id: 'general', label: () => t('nav_general'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <circle cx="12" cy="12" r="3"></circle> <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path> </svg>
  ) },
  { id: 'privacy', label: () => t('nav_privacy'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect> <path d="M7 11V7a5 5 0 0 1 10 0v4"></path> </svg>
  ) },
  { id: 'data', label: () => t('nav_data'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse> <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path> <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path> </svg>
  ) },
  { id: 'downloads', label: () => t('nav_downloads'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /> </svg>
  ) },
  { id: 'translation', label: () => t('translation_title'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h12M9 3v2M5 5c1 5 4 8 8 10M13 5c-1 5-4 8-8 10M14 21l4-10 4 10M16 17h4" /></svg>
  ) },
  { id: 'stt', label: () => t('nav_voice'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" /><path d="M19 10v2a7 7 0 01-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /> </svg>
  ) },
  { id: 'hotkeys', label: () => t('nav_hotkeys'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M3 6h18v12H3z"></path> <path d="M7 10h.01"></path> <path d="M11 10h.01"></path> <path d="M15 10h.01"></path> <path d="M7 14h.01"></path> <path d="M11 14h.01"></path> <path d="M15 14h.01"></path> </svg>
  ) },
  { id: 'folders', label: () => t('nav_folders'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path> </svg>
  ) },
  { id: 'devices', label: () => t('nav_devices'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect> <line x1="12" y1="18" x2="12.01" y2="18"></line> </svg>
  ) },
  { id: 'storage', label: () => t('nav_storage_mode' as any), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M4 7V4a2 2 0 0 1 2-2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3" /> <polyline points="14 2 14 8 20 8" /> <path d="M2 15h10" /> <path d="M9 18l3-3-3-3" /> </svg>
  ) },
  { id: 'agents', label: () => t('agents_title'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5" /><line x1="12" y1="19" x2="20" y2="19" /></svg>
  ) },
  { id: 'language', label: () => t('nav_language'), icon: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <circle cx="12" cy="12" r="10"></circle> <line x1="2" y1="12" x2="22" y2="12"></line> <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path> </svg>
  ) },
];

/** Build versions at the foot of the Settings sidebar, so a screenshot maps to a release. */
const VersionLine = () => {
  const [server, setServer] = createSignal<string | null>(null);
  let live = true;
  onCleanup(() => { live = false; });
  onSettled(() => {
    void fetchServerVersion().then((v) => { if (live) setServer(v); });
  });
  return (
    <div class="settings-version">
      <span dir="ltr">Vasyapp {APP_VERSION}</span>
      <Show when={server()}><span dir="ltr">vasya-server {server()}</span></Show>
    </div>
  );
};

export const AccountSettings = (props: AccountSettingsProps) => {
  const accounts = useAccountsStore();
  const downloads = useDownloadStore();
  const initialSection = props.initialSection ?? 'general';
  const [section, setSection] = createSignal<SettingsSection>(initialSection);
  const [mobileContentOpen, setMobileContentOpen] = createSignal(initialSection !== 'general');
  const [showProfileEdit, setShowProfileEdit] = createSignal(false);
  const [loggingOut, setLoggingOut] = createSignal(false);
  const activeAccount = createMemo(() => accounts.accounts.find((acc) => acc.id === accounts.activeAccountId) ?? null);
  const pendingDownloads = () => downloads.active + downloads.queued;

  const open = (id: SettingsSection) => {
    setSection(id);
    setMobileContentOpen(true);
  };

  const handleLogout = async () => {
    const account = useAccountsStore.getState().getActiveAccount();
    if (!account || loggingOut()) return;
    if (!window.confirm(t(serviceInfo(serviceOf(account)).removeConfirmKey, { name: account.userInfo.first_name }))) return;
    setLoggingOut(true);
    try {
      await removeAccountFromDevice(account);
      props.onClose();
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <div class="account-settings-overlay" onClick={() => props.onClose()}>
        <div class={`account-settings ${mobileContentOpen() ? 'mobile-content-open' : ''}`} onClick={(e) => e.stopPropagation()}>
          <aside class="settings-sidebar">
            <div class="settings-sidebar-header">
              <button class="icon-button" onClick={() => props.onClose()} title={t('close')}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </button>
              <h2>{t('settings')}</h2>
            </div>

            <div class="settings-profile" onClick={() => setShowProfileEdit(true)} style={{ 'cursor': 'pointer' }}>
              <div class="settings-profile-avatar">
                {activeAccount()?.userInfo?.first_name?.substring(0, 1)?.toUpperCase() || 'ME'}
              </div>
              <div class="settings-profile-info">
                <div class="settings-profile-name">{activeAccount()?.userInfo?.first_name || 'User'}</div>
                <div class="settings-profile-phone">{activeAccount()?.userInfo?.phone || ''}</div>
              </div>
            </div>

            <nav class="settings-nav">
              <For each={NAV.filter((item) => item.id !== 'agents' || agentToken() !== null)}>
                {(item) => (
                  <button class={`settings-nav-item ${section() === item.id ? 'active' : ''}`} onClick={() => open(item.id)}>
                    <span class="settings-nav-icon" aria-hidden="true">{item.icon()}</span>
                    {item.label()}
                    <Show when={item.id === 'downloads' && pendingDownloads() > 0}>
                      <span class="settings-nav-badge">{pendingDownloads()}</span>
                    </Show>
                  </button>
                )}
              </For>
            </nav>

            <div class="settings-sidebar-footer">
              <button class="settings-nav-item logout-button" onClick={() => void handleLogout()} disabled={loggingOut()}>
                <span class="settings-nav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                </span>
                {loggingOut() ? t('logging_out') : t(serviceInfo(serviceOf(activeAccount() ?? {})).removeKey)}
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
            <button class="settings-close" onClick={() => props.onClose()} title={t('close')} aria-label={t('close')}>✕</button>
            <Switch>
              <Match when={section() === 'general'}><GeneralSection /></Match>
              <Match when={section() === 'privacy'}><PrivacySection /></Match>
              <Match when={section() === 'data'}><DataSection /></Match>
              <Match when={section() === 'downloads'}><DownloadsSection /></Match>
              <Match when={section() === 'stt'}><SttSection /></Match>
              <Match when={section() === 'translation'}><TranslationSettings /></Match>
              <Match when={section() === 'accounts'}><AccountsSettings onClose={props.onClose} initialAdd={props.initialAdd} /></Match>
              <Match when={section() === 'hotkeys'}><HotkeysSection /></Match>
              <Match when={section() === 'language'}><LanguageSection /></Match>
              <Match when={section() === 'folders'}><FoldersSection /></Match>
              <Match when={section() === 'storage'}><StorageSection /></Match>
              <Match when={section() === 'agents'}><AgentAccessSection /></Match>
              <Match when={section() === 'devices'}><DevicesSection /></Match>
            </Switch>
          </main>
        </div>
      </div>

      <Show when={showProfileEdit()}>
        <ProfileSettings onClose={() => setShowProfileEdit(false)} />
      </Show>
    </>
  );
};
