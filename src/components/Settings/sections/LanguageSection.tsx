import { For, Show } from 'solid-js';
import { t, useLanguageStore, LANGUAGES, languageName } from '../../../i18n';

export const LanguageSection = () => {
  const lang = useLanguageStore();
  return (
    <div class="settings-content">
      <h2>{t('language')}</h2>
      <div class="settings-group">
        <For each={LANGUAGES}>
          {(entry) => {
            const localName = () => languageName(entry.code, lang.language);
            const current = () => entry.code === lang.language;
            return (
              <div
                class={`settings-item clickable ${current() ? 'active-listening' : ''}`}
                onClick={() => { void useLanguageStore.getState().setLanguage(entry.code); }}
              >
                <div class="settings-item-label">
                  <div class="settings-item-title" lang={entry.code}>{entry.name}</div>
                  <Show when={localName() !== entry.name}>
                    <div class="settings-item-description">{localName()}</div>
                  </Show>
                </div>
                <Show when={current()}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </Show>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
};
