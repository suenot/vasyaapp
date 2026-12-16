import { invoke } from '../transport';
import { useAccountsStore, type Account } from '../store/accountsStore';
import { useAuthStore } from '../store/authStore';
import { messengerApi } from './messengerApi';
import { serviceOf } from './accountServices';

/** Take an account off this device: sign out of Telegram, or remove a WhatsApp or email account from the engine.
 * The account leaves the list and the next one becomes active; with none left the app goes back to adding one. */
export async function removeAccountFromDevice(account: Pick<Account, 'id' | 'kind'>): Promise<void> {
  const kind = serviceOf(account);
  if (kind === 'telegram') await invoke('logout', { accountId: account.id });
  else await messengerApi('DELETE', '/' + kind + '/accounts/' + account.id);
  useAccountsStore.getState().removeAccount(account.id);
  if (useAccountsStore.getState().accounts.length === 0) useAuthStore.getState().logout();
}
