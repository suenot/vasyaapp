import { create, persist } from '../store/create';
import { en, type Locale, type TranslationKey } from './locales/en';
import { LANGUAGES, detectLanguage, isLanguage, isRtl, type Language } from './languages';

export { LANGUAGES, languageName, type Language } from './languages';

// English ships in the main bundle as the fallback; every other locale is its
// own chunk, loaded when it is chosen.
const loaders = import.meta.glob<{ default: Locale }>(['./locales/*.ts', '!./locales/en.ts']);
const tables: Partial<Record<Language, Locale>> = { en };

async function loadLanguage(lang: Language): Promise<void> {
  if (tables[lang]) return;
  const load = loaders[`./locales/${lang}.ts`];
  if (!load) return;
  try {
    tables[lang] = (await load()).default;
  } catch (e) {
    console.error(`[i18n] could not load ${lang}`, e);
  }
}

function applyToDocument(lang: Language) {
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
}

interface LanguageStore {
  language: Language;
  setLanguage: (lang: Language) => Promise<void>;
}

export const useLanguageStore = create<LanguageStore>()(
  persist(
    (set) => ({
      language: detectLanguage(typeof navigator === 'undefined' ? undefined : navigator.languages),
      setLanguage: async (language) => {
        await loadLanguage(language);
        applyToDocument(language);
        set({ language });
      },
    }),
    {
      name: 'app-language',
      merge: (persisted, current) => {
        const lang = (persisted as Partial<LanguageStore> | undefined)?.language;
        return isLanguage(lang) ? { ...current, language: lang } : current;
      },
    }
  )
);

/** Load the saved (or detected) language before the first render, so the UI never flashes English. */
export async function initLanguage(): Promise<void> {
  const lang = useLanguageStore.getState().language;
  await loadLanguage(lang);
  applyToDocument(lang);
}

const languageStore = useLanguageStore();

/** The current language as a tracked read. */
export const currentLanguage = (): Language => languageStore.language;

/**
 * Translate a key. Called in JSX, a memo or effect compute, it tracks the language, so the text
 * changes when the language does. The locale chunk is loaded before the language switches.
 */
export function t(key: TranslationKey, params?: Record<string, string>): string {
  const table = tables[languageStore.language] ?? en;
  let value = table[key] || en[key] || key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replace(`{${k}}`, v);
    }
  }
  return value;
}

export function useTranslation() {
  return { t, language: currentLanguage };
}

/** Kept for code that lists languages by key. */
export const LANGUAGE_LABELS = Object.fromEntries(LANGUAGES.map((l) => [l.code, l.name])) as Record<Language, string>;

export type { TranslationKey };
