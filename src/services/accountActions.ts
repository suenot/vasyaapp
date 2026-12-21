import { invoke } from '../transport';
import { useAccountsStore, type Account } from '../store/accountsStore';
import { useAuthStore } from '../store/authStore';
import { messengerApi } from './messengerApi';
import { serviceOf } from './accountServices';
import { forgetSyncedAccount } from '../data/sync';
import { forgetChatAvatars } from '../data/chatAvatars';
import { useRailStore } from '../store/railStore';
import { forgetAccount } from '../store/railLayout';

/** Take an account off this device: sign out of Telegram, or remove a WhatsApp or email account from the engine.
 * The account leaves the list and the next one becomes active; with none left the app goes back to adding one.
 * Its chats and messages are dropped from the local copy of the change feed. */
export async function removeAccountFromDevice(account: Pick<Account, 'id' | 'kind'>): Promise<void> {
  const kind = serviceOf(account);
  if (kind === 'telegram') await invoke('logout', { accountId: account.id });
  else await messengerApi('DELETE', '/' + kind + '/accounts/' + account.id);
  useAccountsStore.getState().removeAccount(account.id);
  const rail = useRailStore.getState();
  rail.setLayout(forgetAccount(rail.layout, account.id));
  // The device forgets the account's chats and messages too, not only its session.
  forgetChatAvatars(account.id);
  await forgetSyncedAccount(account.id).catch((err) => console.warn('[sync] could not drop the local copy of an account:', err));
  if (useAccountsStore.getState().accounts.length === 0) useAuthStore.getState().logout();
}
