import { onCleanup } from 'solid-js';
import { Portal } from '@solidjs/web';
import type { JSX } from '@solidjs/web';
import { t } from '../../i18n';
import './NewChatDialog.css';

const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

/** Escape closes the dialog; the page under it does not scroll while it is open. */
export function useDialogChrome(onClose: () => void) {
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };
  window.addEventListener('keydown', onKey, true);
  document.body.style.overflow = 'hidden';
  onCleanup(() => {
    window.removeEventListener('keydown', onKey, true);
    document.body.style.overflow = '';
  });
}

interface DialogShellProps {
  title: string;
  onClose: () => void;
  children: JSX.Element;
}

export const DialogShell = (props: DialogShellProps) => (
  <Portal mount={document.body}>
    <div class="new-chat-dialog-overlay" onClick={(e: MouseEvent) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div class="new-chat-dialog">
        {/* Header */}
        <div class="new-chat-dialog-header">
          <span class="new-chat-dialog-title">{props.title}</span>
          <button class="new-chat-dialog-close" onClick={() => props.onClose()} aria-label={t('close')}>
            <CloseIcon />
          </button>
        </div>
        {props.children}
      </div>
    </div>
  </Portal>
);
