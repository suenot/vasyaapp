import { createMemo, Show } from 'solid-js';
import { Chat } from '../../types/telegram';
import { t, currentLanguage, type TranslationKey } from '../../i18n';
import { formatChatTime, previewOf } from '../../utils/chatTime';
import { useChatOrganizerStore } from '../../store/chatOrganizerStore';
import { chatLabel } from '../../extensions/store';
import { sameLabel } from '../../extensions/titles';
import { useChatAvatar } from '../../data/chatAvatars';

interface ChatListItemProps {
  chat: Chat;
  /** The account of the list; lets an extension name the chat (see docs/extensions.md). */
  accountId?: string;
  isSelected: boolean;
  isFavorite: boolean;
  isHighlighted?: boolean;
  onChatClick: (chatId: number) => void;
  onContextMenu: (e: MouseEvent, chatId: number) => void;
  /** Bulk-select mode: clicking toggles a checkbox instead of opening the chat. */
  selectionMode?: boolean;
  checked?: boolean;
  selectable?: boolean;
  onSelectToggle?: (chatId: number, shift: boolean) => void;
}

export const ChatListItem = (props: ChatListItemProps) => {
  const organizer = useChatOrganizerStore();
  const handleClick = (e: MouseEvent) => {
    if (props.selectionMode) {
      if (props.selectable ?? true) props.onSelectToggle?.(props.chat.id, e.shiftKey);
      return;
    }
    props.onChatClick(props.chat.id);
  };

  const time = () => props.chat.lastMessageDate ? formatChatTime(props.chat.lastMessageDate, currentLanguage(), t('chat_yesterday')) : '';
  const preview = () => previewOf(props.chat.lastMessage, props.chat.lastMessageMedia, (k) => t(k as TranslationKey));
  const isPinned = () => organizer.pinned.includes(props.chat.id);
  const label = createMemo(() => chatLabel(props.accountId, props.chat), { equals: sameLabel });
  const shownTitle = () => label()?.title ?? props.chat.title;
  const avatar = useChatAvatar(() => props.accountId, () => props.chat, { whenVisible: true });

  const classNames = () => [
    'chat-item',
    props.isSelected ? 'selected' : '',
    props.isFavorite ? 'favorite' : '',
    props.isHighlighted ? 'keyboard-highlighted' : '',
    props.selectionMode ? 'selection-mode' : '',
    props.selectionMode && props.checked ? 'checked' : '',
    props.selectionMode && !(props.selectable ?? true) ? 'not-selectable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      class={classNames()}
      onClick={handleClick}
      onContextMenu={(e) => props.onContextMenu(e, props.chat.id)}
    >
      <Show when={props.selectionMode}>
        <span class={`chat-select-box${props.checked ? ' on' : ''}`} aria-checked={props.checked ? 'true' : 'false'} role="checkbox">
          <Show when={props.checked}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </Show>
        </span>
      </Show>
      <div class="chat-avatar" ref={avatar.ref}>
        <Show
          when={avatar.src()}
          fallback={<span class="avatar-placeholder">{props.chat.title.substring(0, 1).toUpperCase()}</span>}
        >
          {(src) => <img src={src()} alt={props.chat.title} class="avatar-image" />}
        </Show>
      </div>
      <div class="chat-info">
        <div class="chat-info-top">
          <div class="chat-title-row">
            <Show when={props.chat.isForum}>
              <span class="chat-forum-badge" title={t('forum_group')}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                  <line x1="9" y1="10" x2="15" y2="10" />
                  <line x1="9" y1="14" x2="13" y2="14" />
                </svg>
              </span>
            </Show>
            <div class="chat-title" title={shownTitle() !== props.chat.title ? props.chat.title : undefined}>{shownTitle()}</div>
            <Show when={isPinned()}>
              <svg class="chat-pin-mark" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-label={t('topic_pinned')} style={{ 'flex-shrink': 0, 'opacity': 0.55, 'margin-left': '4px' }}>
                <path d="M16 3a1 1 0 0 1 .7 1.7L15 6.4V11l2.7 2.7a1 1 0 0 1-.7 1.7h-4v5.6a1 1 0 0 1-2 0v-5.6H7a1 1 0 0 1-.7-1.7L9 11V6.4L7.3 4.7A1 1 0 0 1 8 3z" />
              </svg>
            </Show>
          </div>
          <div class="chat-meta-right">
            <div class="chat-time">{time()}</div>
          </div>
        </div>
        <div class="chat-info-bottom">
          <div class="chat-preview">
            <Show when={preview()} fallback={t('no_messages')}>
              <Show
                when={props.chat.lastMessageOutgoing}
                fallback={<Show when={props.chat.lastMessageSender}><span class="preview-sender">{props.chat.lastMessageSender}: </span></Show>}
              >
                <span class="preview-sender">{t('chat_you')}: </span>
              </Show>
              {preview()}
            </Show>
          </div>
          <Show when={props.chat.unreadCount > 0}>
            <div class={`unread-count${props.chat.isMuted ? ' muted' : ''}`}>
              {props.chat.unreadCount > 999 ? '999+' : props.chat.unreadCount}
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
};
