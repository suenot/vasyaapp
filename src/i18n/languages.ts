/** UI languages: code (BCP 47, also the locale file name) and the name in that language. */
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
  { code: 'uk', name: 'Українська' },
  { code: 'zh', name: '简体中文' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'es', name: 'Español' },
  { code: 'pt', name: 'Português' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'pl', name: 'Polski' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'ar', name: 'العربية' },
  { code: 'fa', name: 'فارسی' },
  { code: 'he', name: 'עברית' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'th', name: 'ไทย' },
  { code: 'cs', name: 'Čeština' },
  { code: 'sv', name: 'Svenska' },
  { code: 'da', name: 'Dansk' },
  { code: 'nb', name: 'Norsk bokmål' },
  { code: 'fi', name: 'Suomi' },
  { code: 'ro', name: 'Română' },
  { code: 'hu', name: 'Magyar' },
  { code: 'el', name: 'Ελληνικά' },
  { code: 'bg', name: 'Български' },
  { code: 'kk', name: 'Қазақ тілі' },
  { code: 'uz', name: 'Oʻzbekcha' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

const CODES = new Set<string>(LANGUAGES.map((l) => l.code));
const ALIASES: Record<string, Language> = { no: 'nb', nn: 'nb', iw: 'he' };
const RTL = new Set<string>(['ar', 'fa', 'he']);

export const isLanguage = (code: unknown): code is Language => typeof code === 'string' && CODES.has(code);

export const isRtl = (lang: string) => RTL.has(lang);

/** First supported language from the system preference list (navigator.languages), else English. */
export function detectLanguage(preferred: readonly string[] | undefined): Language {
  for (const tag of preferred ?? []) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (isLanguage(base)) return base;
    if (ALIASES[base]) return ALIASES[base];
  }
  return 'en';
}

/** Name of a language (any ISO code) in the UI language, e.g. "German" or "Deutsch". */
export function languageName(code: string, uiLanguage: string): string {
  try {
    const name = new Intl.DisplayNames([uiLanguage, 'en'], { type: 'language' }).of(code);
    if (name && name !== code) return name.charAt(0).toLocaleUpperCase(uiLanguage) + name.slice(1);
  } catch {
    // unknown code or no Intl.DisplayNames: fall through
  }
  return code;
}
