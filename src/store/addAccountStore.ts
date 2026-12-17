import { create } from './create';

/** Where the Telegram sign-in form was opened from: the add-account chooser, or Settings > Accounts
 * (then its Cancel goes straight back to the account that was open). */
export type TelegramLoginFrom = 'chooser' | 'settings';

interface AddAccountStore {
  telegramLogin: TelegramLoginFrom | null;
  setTelegramLogin: (from: TelegramLoginFrom | null) => void;
}

/** Not persisted: after a reload adding an account starts from the chooser again. */
export const useAddAccountStore = create<AddAccountStore>()((set) => ({
  telegramLogin: null,
  setTelegramLogin: (telegramLogin) => set({ telegramLogin }),
}));
