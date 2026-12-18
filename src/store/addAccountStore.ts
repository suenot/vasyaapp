import { create } from './create';

/** Where the Telegram sign-in form was opened from: the first-run chooser, Settings > Accounts or
 * the rail's add menu. With an account open the form is a dialog over the app; without one it is
 * the full-screen first sign-in. */
export type TelegramLoginFrom = 'chooser' | 'settings' | 'rail';

interface AddAccountStore {
  telegramLogin: TelegramLoginFrom | null;
  setTelegramLogin: (from: TelegramLoginFrom | null) => void;
}

/** Not persisted: after a reload adding an account starts from the chooser again. */
export const useAddAccountStore = create<AddAccountStore>()((set) => ({
  telegramLogin: null,
  setTelegramLogin: (telegramLogin) => set({ telegramLogin }),
}));
