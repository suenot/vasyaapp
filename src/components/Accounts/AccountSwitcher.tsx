import { createEffect, createSignal, For, Show } from 'solid-js';
import { invoke, convertFileSrc } from '../../transport';
import { useAccountsStore } from '../../store/accountsStore';
import { removeAccountFromDevice } from '../../services/accountActions';
import { serviceInfo, serviceName, serviceOf } from '../../services/accountServices';
import { t } from '../../i18n';
import './AccountSwitcher.css';

interface ContextMenu {
  accountId: string;
  x: number;
  y: number;
}

const PlusIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"></line>
    <line x1="5" y1="12" x2="19" y2="12"></line>
  </svg>
);

export const AccountSwitcher = () => {
  const store = useAccountsStore();
  const [avatars, setAvatars] = createSignal<Record<string, string>>({});
  const [contextMenu, setContextMenu] = createSignal<ContextMenu | null>(null);
  const [loggingOut, setLoggingOut] = createSignal<string | null>(null);

  // Fetch avatars only for accounts we don't already have, and only when the
  // *set* of accounts changes — switching the active account rebuilds the
  // account objects but not their ids, so this does not refetch every avatar.
  createEffect(
    () => store.accounts.map((a) => a.id).join(','),
    () => {
      const load = () => useAccountsStore.getState().accounts.forEach((acc) => {
        if (avatars()[acc.id]) return;
        invoke<string | null>('get_my_avatar', { accountId: acc.id })
          .then((path) => {
            if (path) {
              setAvatars((prev) => ({ ...prev, [acc.id]: path }));
            }
          })
          .catch(() => { });
      });
      load();
      // Once more shortly after: a messenger link that was still reconnecting answers "no picture" at first.
      const retry = setTimeout(load, 8000);
      return () => clearTimeout(retry);
    },
  );

  createEffect(
    () => contextMenu() !== null,
    (open) => {
      if (!open) return;
      const handler = () => setContextMenu(null);
      window.addEventListener('click', handler);
      return () => window.removeEventListener('click', handler);
    },
  );

  const handleSwitch = (accountId: string) => {
    if (accountId === store.activeAccountId) return;
    useAccountsStore.getState().setActiveAccount(accountId);
  };

  const handleAddAccount = () => {
    useAccountsStore.getState().clearActiveAccount();
  };

  const handleContextMenu = (e: MouseEvent, accountId: string) => {
    e.preventDefault();
    setContextMenu({ accountId, x: e.clientX, y: e.clientY });
  };

  const handleLogout = async (accountId: string) => {
    setContextMenu(null);
    const account = useAccountsStore.getState().accounts.find((a) => a.id === accountId);
    if (!account || !window.confirm(t(serviceInfo(serviceOf(account)).removeConfirmKey, { name: account.userInfo.first_name }))) return;
    setLoggingOut(accountId);
    try {
      await removeAccountFromDevice(account);
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setLoggingOut(null);
    }
  };

  return (
    <Show
      when={store.accounts.length > 0}
      fallback={
        <div class="account-circles">
          <button
            class="account-circle add-account"
            onClick={handleAddAccount}
            title={t('add_account')}
          >
            <PlusIcon />
          </button>
        </div>
      }
    >
      <div class="account-circles">
        <div class="circles-group">
          <For each={store.accounts}>
            {(account, index) => (
              <button
                class={`account-circle ${account.id === store.activeAccountId ? 'active' : ''} ${loggingOut() === account.id ? 'logging-out' : ''}`}
                data-kind={account.kind ?? 'telegram'}
                onClick={() => handleSwitch(account.id)}
                onContextMenu={(e) => handleContextMenu(e, account.id)}
                style={{ '--index': index() }}
                title={`${[account.userInfo.first_name, account.userInfo.last_name].filter(Boolean).join(' ')}${account.kind && account.kind !== 'telegram' ? ' (' + serviceName(account.kind, t) + ')' : ''}`}
              >
                <Show
                  when={avatars()[account.id]}
                  fallback={
                    <div class="avatar-placeholder">
                      {account.userInfo.first_name.charAt(0).toUpperCase()}
                    </div>
                  }
                >
                  {(path) => <img src={convertFileSrc(path())} alt="" class="avatar-image" />}
                </Show>
              </button>
            )}
          </For>
          <button
            class="account-circle add-account"
            onClick={handleAddAccount}
            style={{ '--index': store.accounts.length }}
            title={t('add_account')}
          >
            <PlusIcon />
          </button>
        </div>

        <Show when={contextMenu()}>
          {(menu) => (
            <div
              class="account-context-menu"
              style={{ 'left': `${menu().x}px`, 'top': `${menu().y}px` }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                class="account-context-menu-item logout"
                onClick={() => handleLogout(menu().accountId)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                {t(serviceInfo(serviceOf(store.accounts.find((a) => a.id === menu().accountId) ?? {})).removeKey)}
              </button>
            </div>
          )}
        </Show>
      </div>
    </Show>
  );
};
