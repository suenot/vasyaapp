import { create } from 'zustand';

/** UI flags shared by the account switcher and the app shell (not persisted).
 * open: the WhatsApp/email inbox replaces the Telegram layout.
 * adding: the add-account chooser is shown (also over the inbox).
 * telegramLogin: the Telegram sign-in form was picked in the chooser. */
interface MessengersViewStore {
  open: boolean;
  adding: boolean;
  telegramLogin: boolean;
  setOpen: (open: boolean) => void;
  setAdding: (adding: boolean) => void;
  setTelegramLogin: (telegramLogin: boolean) => void;
}

export const useMessengersViewStore = create<MessengersViewStore>()((set) => ({
  open: false,
  adding: false,
  telegramLogin: false,
  setOpen: (open) => set({ open, adding: false }),
  setAdding: (adding) => set({ adding }),
  setTelegramLogin: (telegramLogin) => set({ telegramLogin, adding: false }),
}));
