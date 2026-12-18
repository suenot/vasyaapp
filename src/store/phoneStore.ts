import { create } from './create';

const KEY = 'vasya-phones-hidden';

interface PhoneState {
  /** The viewer hides phone numbers: they show masked until shown again. Remembered on this device. */
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
}

export const usePhoneStore = create<PhoneState>((set) => {
  let initial = false;
  try {
    initial = localStorage.getItem(KEY) === '1';
  } catch {
    initial = false;
  }
  return {
    hidden: initial,
    setHidden: (hidden) => {
      try {
        localStorage.setItem(KEY, hidden ? '1' : '0');
      } catch {
        // A storage that refuses writes still lets the choice hold for this session.
      }
      set({ hidden });
    },
  };
});
