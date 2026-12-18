import { createEffect, createSignal, Show } from 'solid-js';
import { t } from '../../i18n';
import { usePhoneStore } from '../../store/phoneStore';
import { displayPhone, maskPhone } from '../../utils/phoneFormat';

interface PhoneLineProps {
  /** The contact's number, digits with or without a plus. */
  phone: string;
}

const MENU_WIDTH = 200;
const MENU_HEIGHT = 96;
const PADDING = 8;

/**
 * A contact's phone number, shown in full. A right click opens a small menu: copy the number, or hide
 * (and show again) every number in the app. Hidden numbers are masked but still copyable from the menu.
 */
export const PhoneLine = (props: PhoneLineProps) => {
  const phones = usePhoneStore();
  const [at, setAt] = createSignal<{ x: number; y: number } | null>(null);
  let menu: HTMLDivElement | undefined;

  const open = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.max(PADDING, Math.min(e.clientX, window.innerWidth - MENU_WIDTH - PADDING));
    const y = Math.max(PADDING, Math.min(e.clientY, window.innerHeight - MENU_HEIGHT - PADDING));
    setAt({ x, y });
  };

  createEffect(at, (position) => {
    if (!position) return;
    const close = (e: MouseEvent) => {
      if (menu && menu.contains(e.target as Node)) return;
      setAt(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAt(null);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  });

  const copy = () => {
    void navigator.clipboard?.writeText(displayPhone(props.phone)).catch(() => undefined);
    setAt(null);
  };
  const toggle = () => {
    phones.setHidden(!phones.hidden);
    setAt(null);
  };

  return (
    <>
      <span class="phone-line" onContextMenu={open}>
        {phones.hidden ? maskPhone(props.phone) : displayPhone(props.phone)}
      </span>
      <Show when={at()}>
        {(position) => (
          <div
            class="context-menu phone-menu"
            ref={(el) => { menu = el; }}
            style={{ left: position().x + 'px', top: position().y + 'px' }}
          >
            <button class="context-menu-item" onClick={copy}>{t('phone_copy')}</button>
            <button class="context-menu-item" onClick={toggle}>{phones.hidden ? t('phone_show') : t('phone_hide')}</button>
          </div>
        )}
      </Show>
    </>
  );
};
