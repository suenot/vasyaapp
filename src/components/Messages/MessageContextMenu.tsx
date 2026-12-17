import { createMemo, For, onCleanup, onSettled, Show } from 'solid-js';
import { t, currentLanguage, languageName } from '../../i18n';
import type { TranslationTarget } from '../../utils/peerLanguage';
import './MessageContextMenu.css';

interface MessageContextMenuProps {
  x: number;
  y: number;
  messageId: number;
  messageText?: string;
  isOutgoing: boolean;
  hasMedia: boolean;
  isMarkdownRendered: boolean;
  hasMarkdownContent: boolean;
  onClose: () => void;
  onReply: (messageId: number) => void;
  onForward: (messageId: number) => void;
  onSelect: (messageId: number) => void;
  onDelete: (messageId: number) => void;
  onPin: (messageId: number) => void;
  onEdit: (messageId: number) => void;
  onCopyText: (text: string) => void;
  onToggleMarkdown: (messageId: number) => void;
  /** The languages offered for translating this message (app, English, contact). Empty: no translate items. */
  translateTargets?: TranslationTarget[];
  hasTranslation?: boolean;
  onTranslate?: (messageId: number, target: string) => void;
  onHideTranslation?: (messageId: number) => void;
}

const REACTION_EMOJIS = ['\u{1F44D}', '\u{1F525}', '\u{2764}\u{FE0F}', '\u{1F64F}', '\u{1F601}', '\u{1F92F}', '\u{1F631}'];

const MENU_WIDTH = 220;
const MENU_ESTIMATED_HEIGHT = 400;
const VIEWPORT_PADDING = 8;

export const MessageContextMenu = (props: MessageContextMenuProps) => {
  let menu: HTMLDivElement | undefined;

  // Calculate position to stay within viewport
  const position = createMemo(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let posX = props.x;
    let posY = props.y;

    if (posX + MENU_WIDTH > vw - VIEWPORT_PADDING) {
      posX = vw - MENU_WIDTH - VIEWPORT_PADDING;
    }
    if (posX < VIEWPORT_PADDING) {
      posX = VIEWPORT_PADDING;
    }

    if (posY + MENU_ESTIMATED_HEIGHT > vh - VIEWPORT_PADDING) {
      posY = vh - MENU_ESTIMATED_HEIGHT - VIEWPORT_PADDING;
    }
    if (posY < VIEWPORT_PADDING) {
      posY = VIEWPORT_PADDING;
    }

    return { left: posX, top: posY };
  });

  // Close on click outside
  const handleOverlayMouseDown = (e: MouseEvent) => {
    if (menu && !menu.contains(e.target as Node)) props.onClose();
  };

  // Close on Escape
  const handleKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); props.onClose(); }
  };
  window.addEventListener('keydown', handleKey, true);
  onCleanup(() => window.removeEventListener('keydown', handleKey, true));

  // Adjust position after render if needed (actual height)
  onSettled(() => {
    if (!menu) return;
    const rect = menu.getBoundingClientRect();
    const vh = window.innerHeight;

    if (rect.bottom > vh - VIEWPORT_PADDING) {
      menu.style.top = `${vh - rect.height - VIEWPORT_PADDING}px`;
    }
  });

  const handleReaction = (emoji: string) => {
    // For now, reactions just close the menu.
    // The parent can extend this via an onReaction prop in the future.
    void emoji;
    props.onClose();
  };

  return (
    <div class="message-context-menu-overlay" onMouseDown={handleOverlayMouseDown}>
      <div
        class="message-context-menu"
        ref={(el) => { menu = el; }}
        style={{ 'left': `${position().left}px`, 'top': `${position().top}px` }}
      >
        {/* Emoji reaction bar */}
        <div class="context-menu-emoji-bar">
          <For each={REACTION_EMOJIS}>
            {(emoji) => (
              <button
                class="context-menu-emoji-btn"
                onClick={() => handleReaction(emoji)}
                type="button"
              >
                {emoji}
              </button>
            )}
          </For>
        </div>

        <div class="context-menu-divider" />

        {/* Menu items */}
        <div class="context-menu-items">
          {/* Reply */}
          <button
            class="context-menu-item"
            onClick={() => { props.onReply(props.messageId); props.onClose(); }}
            type="button"
          >
            <span class="context-menu-item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 17 4 12 9 7" />
                <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
              </svg>
            </span>
            <span class="context-menu-item-label">{t('msg_reply')}</span>
          </button>

          {/* Copy text */}
          <Show when={props.messageText}>
            <button
              class="context-menu-item"
              onClick={() => { props.onCopyText(props.messageText ?? ''); props.onClose(); }}
              type="button"
            >
              <span class="context-menu-item-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </span>
              <span class="context-menu-item-label">{t('msg_copy')}</span>
            </button>
          </Show>

          {/* Translate: on request, one message, to a language of my choice */}
          <Show when={props.messageText && props.translateTargets && props.translateTargets.length > 0}>
            <For each={props.translateTargets}>
              {(target) => (
                <button
                  class="context-menu-item"
                  onClick={() => { props.onTranslate?.(props.messageId, target.code); props.onClose(); }}
                  type="button"
                >
                  <span class="context-menu-item-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M5 8l6 6" />
                      <path d="M4 14l6-6 2-3" />
                      <path d="M2 5h12" />
                      <path d="M7 2h1" />
                      <path d="M22 22l-5-10-5 10" />
                      <path d="M14 18h6" />
                    </svg>
                  </span>
                  <span class="context-menu-item-label">{t('msg_translate_to', { language: languageName(target.code, currentLanguage()) })}</span>
                  <Show when={target.kind === 'peer' || target.kind === 'ui'}>
                    <span class="context-menu-item-hint">{t(target.kind === 'peer' ? 'lang_contact' : 'lang_app')}</span>
                  </Show>
                </button>
              )}
            </For>
            <Show when={props.hasTranslation}>
              <button
                class="context-menu-item"
                onClick={() => { props.onHideTranslation?.(props.messageId); props.onClose(); }}
                type="button"
              >
                <span class="context-menu-item-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </span>
                <span class="context-menu-item-label">{t('msg_hide_translation')}</span>
              </button>
            </Show>
          </Show>

          {/* Render / Hide Markdown */}
          <Show when={props.hasMarkdownContent && props.messageText}>
            <button
              class="context-menu-item"
              onClick={() => { props.onToggleMarkdown(props.messageId); props.onClose(); }}
              type="button"
            >
              <span class="context-menu-item-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <Show when={props.isMarkdownRendered} fallback={
                    <>
                      <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />
                      <path d="M13 13l6 6" />
                    </>
                  }>
                    <path d="M17 6.1H3" />
                    <path d="M21 12.1H3" />
                    <path d="M15.1 18H3" />
                  </Show>
                </svg>
              </span>
              <span class="context-menu-item-label">
                {props.isMarkdownRendered ? t('msg_show_plain') : t('msg_render_markdown')}
              </span>
            </button>
          </Show>

          {/* Copy Media */}
          <Show when={props.hasMedia}>
            <button
              class="context-menu-item"
              onClick={() => { props.onClose(); }}
              type="button"
            >
              <span class="context-menu-item-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
              </span>
              <span class="context-menu-item-label">{t('msg_copy_media')}</span>
            </button>
          </Show>

          {/* Save As */}
          <Show when={props.hasMedia}>
            <button
              class="context-menu-item"
              onClick={() => { props.onClose(); }}
              type="button"
            >
              <span class="context-menu-item-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </span>
              <span class="context-menu-item-label">{t('msg_save_as')}</span>
            </button>
          </Show>

          {/* Edit (outgoing only) */}
          <Show when={props.isOutgoing}>
            <button
              class="context-menu-item"
              onClick={() => { props.onEdit(props.messageId); props.onClose(); }}
              type="button"
            >
              <span class="context-menu-item-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </span>
              <span class="context-menu-item-label">{t('msg_edit')}</span>
            </button>
          </Show>

          {/* Pin */}
          <button
            class="context-menu-item"
            onClick={() => { props.onPin(props.messageId); props.onClose(); }}
            type="button"
          >
            <span class="context-menu-item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="12" y1="17" x2="12" y2="22" />
                <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z" />
              </svg>
            </span>
            <span class="context-menu-item-label">{t('msg_pin')}</span>
          </button>

          {/* Forward */}
          <button
            class="context-menu-item"
            onClick={() => { props.onForward(props.messageId); props.onClose(); }}
            type="button"
          >
            <span class="context-menu-item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="15 17 20 12 15 7" />
                <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
              </svg>
            </span>
            <span class="context-menu-item-label">{t('msg_forward')}</span>
          </button>

          {/* Select */}
          <button
            class="context-menu-item"
            onClick={() => { props.onSelect(props.messageId); props.onClose(); }}
            type="button"
          >
            <span class="context-menu-item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 11 12 14 22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </span>
            <span class="context-menu-item-label">{t('msg_select')}</span>
          </button>

          <div class="context-menu-divider" />

          {/* Delete */}
          <button
            class="context-menu-item context-menu-item--danger"
            onClick={() => { props.onDelete(props.messageId); props.onClose(); }}
            type="button"
          >
            <span class="context-menu-item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </span>
            <span class="context-menu-item-label">{t('msg_delete')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
