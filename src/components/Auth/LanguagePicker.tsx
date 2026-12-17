import { createEffect, createSignal, For, Show } from 'solid-js';
import { useLanguageStore, LANGUAGE_LABELS, LANGUAGES } from '../../i18n';
import './LoginForm.css';

/** Globe button with the list of UI languages, shown on the screens before sign-in. */
export const LanguagePicker = () => {
  const lang = useLanguageStore();
  const [open, setOpen] = createSignal(false);
  let root: HTMLDivElement | undefined;

  // Close on a click outside the picker or on Escape.
  createEffect(open, (isOpen) => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  });

  return (
    <div class="login-lang-selector" ref={(el) => { root = el; }}>
      <button
        type="button"
        class="login-lang-button"
        aria-haspopup="listbox"
        aria-expanded={open() ? 'true' : 'false'}
        onClick={() => setOpen((p) => !p)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
        </svg>
        {LANGUAGE_LABELS[lang.language]}
      </button>
      <Show when={open()}>
        <div class="login-lang-menu" role="listbox">
          <For each={LANGUAGES}>
            {(item) => (
              <button
                type="button"
                lang={item.code}
                role="option"
                aria-selected={item.code === lang.language ? 'true' : 'false'}
                class={['login-lang-menu-item', { active: item.code === lang.language }]}
                onClick={() => { void useLanguageStore.getState().setLanguage(item.code); setOpen(false); }}
              >
                {item.name}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};
