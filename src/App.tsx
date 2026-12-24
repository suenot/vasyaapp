import { createEffect, createMemo, Match, onCleanup, onSettled, Show, Switch } from 'solid-js';
import { LoginForm } from './components/Auth/LoginForm';
import { AddAccountChooser } from './components/Auth/AddAccountChooser';
import { ServerConnect } from './components/Auth/ServerConnect';
import { getTransportMode, invoke, isServerConfigured } from './transport';
import { startSync } from './data/sync';
import { MainLayout } from './components/Layout/MainLayout';
import { ApiSettings } from './components/Settings/ApiSettings';
import { CallOverlay } from './components/Call';
import { refreshProviderAccounts } from './services/providerAccounts';
import { startServerRail } from './services/serverRail';
import { startInstallApp } from './services/installApp';
import { useSettingsStore } from './store/settingsStore';
import { useAccountsStore } from './store/accountsStore';
import { isProviderKind } from './transport/providerRegistry';
import { useAddAccountStore } from './store/addAccountStore';
import { useThemeStore, themeForAccountKind } from './store/themeStore';
import { useConnectionStore } from './store/connectionStore';
import { useSttStore } from './store/sttStore';
import { useCallStore } from './store/callStore';
import { useGroupCallStore } from './store/groupCallStore';
import { useSystemTheme } from './hooks/useSystemTheme';
import { useTauriEvent } from './hooks/useTauriEvent';
import { useTauriCommand } from './hooks/useTauriCommand';
import { ErrorBoundary } from './components/ErrorBoundary';
import "./App.css";

interface ConnectionStatusEvent {
  accountId: string;
  status: 'connected' | 'disconnected' | 'reconnecting';
}

function App() {
  const settings = useSettingsStore();
  const accountsState = useAccountsStore();
  const theme = useThemeStore();
  const addAccount = useAddAccountStore();
  const systemTheme = useSystemTheme();
  const updateApiCredentials = useTauriCommand<void, { apiId: number; apiHash: string }>('update_api_credentials');

  const activeAccount = createMemo(
    () => accountsState.accounts.find((a) => a.id === accountsState.activeAccountId) ?? null,
  );

  onSettled(() => {
    // The backend may already hold credentials (bundled .env).
    if (!useSettingsStore.getState().isConfigured) {
      // Called directly: before setup this fails by design, so it is not logged.
      invoke<boolean>('has_api_credentials')
        .then((has) => { if (has) useSettingsStore.getState().markConfigured(); })
        .catch(() => { /* backend not ready yet: the setup screen stays */ });
    }
    useSttStore.getState().loadSettings();
    // Re-arm the local API server if its toggle was left on (desktop only;
    // a no-op when disabled or when the backend lacks the command).
    useSettingsStore.getState().syncLocalApi();
  });

  const stopCalls = useCallStore.getState().setupListeners();
  const stopGroupCalls = useGroupCallStore.getState().setupListeners();
  onCleanup(() => {
    stopCalls();
    stopGroupCalls();
  });

  // Connection status from the Rust backend
  useTauriEvent<ConnectionStatusEvent>('connection-status', (evt) => {
    const c = useConnectionStore.getState();
    switch (evt.status) {
      case 'connected': c.setConnected(); break;
      case 'disconnected': c.setDisconnected(); break;
      case 'reconnecting': c.setReconnecting(); break;
    }
  });

  createEffect(() => settings.interfaceScale, (scale) => {
    document.documentElement.style.zoom = `${scale / 100}`;
    // Sizes taken from the window (--app-vh) are divided by it, so the app still fits the window.
    document.documentElement.style.setProperty('--app-zoom', `${scale / 100}`);
  });

  createEffect(() => settings.messageTextSize, (size) => {
    const sizes = { small: '13px', medium: '14.5px', large: '16px' };
    document.documentElement.style.setProperty('--message-font-size', sizes[size]);
  });

  createEffect(
    () => {
      const kind = activeAccount()?.kind;
      return theme.themeSetting === 'system' ? systemTheme()
        : theme.themeSetting === 'auto' ? themeForAccountKind(kind)
        : theme.themeSetting;
    },
    (effective) => {
      useThemeStore.getState().setEffectiveTheme(effective as any);
      if (effective === 'light') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', effective);
    },
  );

  const handleApiSave = async (apiId: string, apiHash: string) => {
    try {
      await updateApiCredentials({ apiId: parseInt(apiId), apiHash });
      useSettingsStore.getState().setApiCredentials(apiId, apiHash);
    } catch (err) {
      console.error('Failed to update API credentials:', err);
      alert(`Ошибка при сохранении API credentials: ${err}`);
    }
  };

  // Remember the previous active account so a cancelled sign-in can return to it.
  let prevAccountId: string | null = useAccountsStore.getState().activeAccountId;
  createEffect(() => accountsState.activeAccountId, (id) => {
    if (id) {
      prevAccountId = id;
      // Adding an account starts with a choice of network; Telegram continues to the sign-in form.
      useAddAccountStore.getState().setTelegramLogin(null);
    }
  });

  // WhatsApp, email, Discord, LinkedIn, X and Instagram accounts of the engine join the account list. On the desktop the local
  // API is started only for people who already use messengers.
  const serverReady = createMemo(() =>
    getTransportMode() === 'remote'
      ? isServerConfigured()
      : accountsState.accounts.some((a) => isProviderKind(a.kind)),
  );
  createEffect(serverReady, (ready) => {
    if (ready) void refreshProviderAccounts();
  });

  // A remote server's chats and recent messages follow its change feed into a local copy.
  if (getTransportMode() === 'remote' && isServerConfigured()) onCleanup(startSync());
  // So do the rail's folders and the Telegram accounts signed in on it.
  onCleanup(startInstallApp());
  onCleanup(startServerRail());

  const handleLoginCancel = () => {
    const fallbackId = prevAccountId || useAccountsStore.getState().accounts[0]?.id;
    if (fallbackId) useAccountsStore.getState().setActiveAccount(fallbackId);
  };

  // Web build talking to a remote server: the connection gate comes first.
  const needsServer = getTransportMode() === 'remote' && !isServerConfigured();

  return (
    <Switch>
      <Match when={needsServer}>
        <div class="app">
          <ServerConnect />
        </div>
      </Match>
      <Match when={!settings.isConfigured}>
        <div class="app">
          <ApiSettings onSave={handleApiSave} />
        </div>
        <CallOverlay />
      </Match>
      <Match when={activeAccount()}>
        <div class="app">
          <ErrorBoundary><MainLayout /></ErrorBoundary>
        </div>
        <Show when={addAccount.telegramLogin}>
          <LoginForm dialog onCancel={() => useAddAccountStore.getState().setTelegramLogin(null)} />
        </Show>
        <CallOverlay />
      </Match>
      <Match when={true}>
        <div class="app">
          <ErrorBoundary>
            <Show
              when={addAccount.telegramLogin}
              fallback={
                <AddAccountChooser
                  onTelegram={() => useAddAccountStore.getState().setTelegramLogin('chooser')}
                  onAccountsClosed={() => void refreshProviderAccounts()}
                  onCancel={accountsState.accounts.length > 0 ? handleLoginCancel : undefined}
                />
              }
            >
              <LoginForm
                onCancel={
                  addAccount.telegramLogin === 'settings' && accountsState.accounts.length > 0
                    ? handleLoginCancel
                    : () => useAddAccountStore.getState().setTelegramLogin(null)
                }
              />
            </Show>
          </ErrorBoundary>
        </div>
        <CallOverlay />
      </Match>
    </Switch>
  );
}

export default App;
