import { createSignal, onCleanup, type Accessor } from 'solid-js';

export type ThemeMode = 'light' | 'dark';

/** The OS color scheme (prefers-color-scheme), updated when it changes. */
export const useSystemTheme = (): Accessor<ThemeMode> => {
  const query = window.matchMedia?.('(prefers-color-scheme: dark)');
  const [theme, setTheme] = createSignal<ThemeMode>(query?.matches ? 'dark' : 'light');
  if (query) {
    const onChange = (e: MediaQueryListEvent) => setTheme(e.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    onCleanup(() => query.removeEventListener('change', onChange));
  }
  return theme;
};
