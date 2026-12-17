// Opens when Enter or the send button is held: send the text as typed, or translated into one of the three languages.
import { For, onCleanup, Show } from 'solid-js';
import { t, currentLanguage, languageName } from '../../i18n';
import type { TranslationTarget } from '../../utils/peerLanguage';
import './SendLanguagePicker.css';

interface SendLanguagePickerProps {
  targets: TranslationTarget[];
  /** A language code, or null to send as typed. */
  onPick: (target: string | null) => void;
  onClose: () => void;
}

export const SendLanguagePicker = (props: SendLanguagePickerProps) => {
  let root: HTMLDivElement | undefined;
  const buttons = () => Array.from(root?.querySelectorAll<HTMLButtonElement>('button') ?? []);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      props.onClose();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const list = buttons();
    if (list.length === 0) return;
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? (at + 1) % list.length : (at <= 0 ? list.length - 1 : at - 1);
    list[next]!.focus();
  };
  const onOutside = (e: MouseEvent) => {
    if (root && !root.contains(e.target as Node)) props.onClose();
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('mousedown', onOutside, true);
  onCleanup(() => {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('mousedown', onOutside, true);
  });
  // No auto-focus: the key that opened this may still be held, and a held Enter would press the focused item.

  return (
    <div class="send-language-picker" role="menu" aria-label={t('send_in_language')} ref={(el) => { root = el; }}>
      <button type="button" role="menuitem" class="send-language-item" onClick={() => props.onPick(null)}>
        <span>{t('send_as_typed')}</span>
      </button>
      <For each={props.targets}>
        {(target) => (
          <button type="button" role="menuitem" class="send-language-item" onClick={() => props.onPick(target.code)}>
            <span>{languageName(target.code, currentLanguage())}</span>
            <Show when={target.kind !== 'en'}>
              <span class="send-language-hint">{t(target.kind === 'peer' ? 'lang_contact' : 'lang_app')}</span>
            </Show>
          </button>
        )}
      </For>
    </div>
  );
};
