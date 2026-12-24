import { create } from './create';
import { persist } from './create';
import { UserInfo } from '../types/telegram';
import { isProviderKind, setProviderAccounts, type ProviderKind } from '../transport/providerRegistry';
import { startAccountId } from './startAccount';

export interface Account {
  id: string;
  userInfo: UserInfo;
  isActive: boolean;
  /** Absent for Telegram (every account saved before messengers existed). */
  kind?: 'telegram' | ProviderKind;
}

export interface ProviderAccountInfo {
  id: string;
  provider: ProviderKind;
  label: string;
}

const isProvider = (account: Account) => isProviderKind(account.kind);

function publishProviders(accounts: Account[]) {
  setProviderAccounts(accounts.filter(isProvider).map((a) => ({ id: a.id, provider: a.kind as ProviderKind })));
}

interface AccountsStore {
  accounts: Account[];
  activeAccountId: string | null;
  /** The account that was open when adding a new one began; the app returns to it after a reload. */
  previousAccountId: string | null;

  addAccount: (id: string, userInfo: UserInfo) => void;
  removeAccount: (id: string) => void;
  setActiveAccount: (id: string) => void;
  clearActiveAccount: () => void;
  getActiveAccount: () => Account | null;
  updateAccountInfo: (id: string, userInfo: UserInfo) => void;
  /** Add Telegram accounts signed in on the server that are not here yet. The open account stays open; with no accounts at all the first one opens. */
  addServerAccounts: (list: { id: string; userInfo: UserInfo }[]) => void;
  /** Mirror the engine's WhatsApp, email, Discord, LinkedIn, X and Instagram accounts into the list; a newly appeared one becomes active. */
  syncProviderAccounts: (list: ProviderAccountInfo[]) => void;
}

export const useAccountsStore = create<AccountsStore>()(
  persist(
    (set, get) => ({
      accounts: [],
      activeAccountId: null,
      previousAccountId: null,

      addAccount: (id, userInfo) => set((state) => {
        const existingAccount = state.accounts.find(acc => acc.id === id);

        if (existingAccount) {
          // Update existing account
          return {
            accounts: state.accounts.map(acc =>
              acc.id === id ? { ...acc, userInfo } : acc
            ),
          };
        }

        // Add new account and make it active
        return {
          accounts: [
            ...state.accounts.map(acc => ({ ...acc, isActive: false })),
            { id, userInfo, isActive: true },
          ],
          activeAccountId: id,
        };
      }),

      removeAccount: (id) => set((state) => {
        const newAccounts = state.accounts.filter(acc => acc.id !== id);
        const newActiveId = state.activeAccountId === id
          ? (newAccounts[0]?.id || null)
          : state.activeAccountId;

        publishProviders(newAccounts);
        return {
          accounts: newAccounts.map(acc => ({
            ...acc,
            isActive: acc.id === newActiveId,
          })),
          activeAccountId: newActiveId,
        };
      }),

      setActiveAccount: (id) => set((state) => ({
        accounts: state.accounts.map(acc => ({
          ...acc,
          isActive: acc.id === id,
        })),
        activeAccountId: id,
      })),

      clearActiveAccount: () => set((state) => ({
        accounts: state.accounts.map(acc => ({ ...acc, isActive: false })),
        activeAccountId: null,
        previousAccountId: state.activeAccountId ?? state.previousAccountId,
      })),

      getActiveAccount: () => {
        const state = get();
        return state.accounts.find(acc => acc.id === state.activeAccountId) || null;
      },

      updateAccountInfo: (id, userInfo) => set((state) => ({
        accounts: state.accounts.map(acc =>
          acc.id === id ? { ...acc, userInfo } : acc
        ),
      })),

      addServerAccounts: (list) => set((state) => {
        const fresh = list.filter((item) => !state.accounts.some((a) => a.id === item.id));
        if (fresh.length === 0) return {};
        const activeAccountId = state.accounts.length === 0 ? fresh[0].id : state.activeAccountId;
        return {
          accounts: [
            ...state.accounts,
            ...fresh.map(({ id, userInfo }): Account => ({ id, userInfo, isActive: id === activeAccountId })),
          ],
          activeAccountId,
        };
      }),

      syncProviderAccounts: (list) => set((state) => {
        const known = new Map(state.accounts.filter(isProvider).map((a) => [a.id, a]));
        const telegram = state.accounts.filter((a) => !isProvider(a));
        const fresh: Account[] = [];
        const kept: Account[] = list.map((item) => {
          const existing = known.get(item.id);
          const account: Account = {
            id: item.id,
            kind: item.provider,
            isActive: existing?.isActive ?? false,
            userInfo: { id: 0, first_name: item.label, phone: '' },
          };
          if (!existing) fresh.push(account);
          return account;
        });
        let accounts = [...telegram, ...kept];
        let activeAccountId = state.activeAccountId;
        // The open account is gone from the server: show the next one, not the add-account screen.
        if (activeAccountId && !accounts.some((a) => a.id === activeAccountId)) activeAccountId = accounts[0]?.id ?? null;
        if (fresh.length > 0) activeAccountId = fresh[0].id;
        accounts = accounts.map((a) => ({ ...a, isActive: a.id === activeAccountId }));
        publishProviders(accounts);
        return { accounts, activeAccountId };
      }),
    }),
    {
      name: 'telegram-accounts',
      // An unfinished add is not restored: with accounts saved, the app starts on one of them.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AccountsStore>;
        const accounts = saved.accounts ?? current.accounts;
        const activeAccountId = startAccountId(accounts.map((a) => a.id), saved.activeAccountId ?? null, saved.previousAccountId ?? null);
        return {
          ...current,
          ...saved,
          accounts: accounts.map((a) => ({ ...a, isActive: a.id === activeAccountId })),
          activeAccountId,
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) publishProviders(state.accounts);
      },
    }
  )
);
