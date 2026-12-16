import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** 'auto' follows the selected account: WhatsApp look for WhatsApp, Telegram look for Telegram, dark for email. */
export type ThemeSetting = 'auto' | 'system' | 'light' | 'dark' | 'blue' | 'whatsapp';
export type ThemeMode = 'light' | 'dark' | 'blue' | 'whatsapp';

/** The theme 'auto' picks for the kind of the selected account. */
export function themeForAccountKind(kind: string | undefined): ThemeMode {
  if (kind === 'whatsapp') return 'whatsapp';
  if (kind === 'email') return 'dark';
  return 'blue';
}

interface ThemeState {
  // Настройка темы (что выбрал пользователь)
  themeSetting: ThemeSetting;

  // Фактическая тема (с учетом system и auto)
  effectiveTheme: ThemeMode;

  // Действия
  setThemeSetting: (setting: ThemeSetting) => void;
  setEffectiveTheme: (theme: ThemeMode) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      themeSetting: 'auto',
      effectiveTheme: 'blue',

      setThemeSetting: (setting) => set({ themeSetting: setting }),
      setEffectiveTheme: (theme) => set({ effectiveTheme: theme }),
    }),
    {
      name: 'telegram-theme-storage',
      version: 1,
      // Версия 0 хранила 'blue' как умолчание: переводим всех на 'auto' один раз.
      migrate: (state: any, version) => (version < 1 ? { ...state, themeSetting: 'auto' } : state),
      // Сохраняем только настройку, эффективную тему вычисляем при загрузке
      partialize: (state) => ({ themeSetting: state.themeSetting }),
    }
  )
);
