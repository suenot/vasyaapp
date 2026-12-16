import { memo, useCallback } from 'react';
import { convertFileSrc } from '../../transport';
import { Chat } from '../../types/telegram';
import { useTranslation, useLanguageStore, type TranslationKey } from '../../i18n';
import { formatChatTime, previewOf } from '../../utils/chatTime';
import { useChatOrganizerStore } from '../../store/chatOrganizerStore';

interface ChatListItemProps {
  chat: Chat;
  isSelected: boolean;
  isFavorite: boolean;
  isHighlighted?: boolean;
  onChatClick: (chatId: number) => void;
  onContextMenu: (e: React.MouseEvent, chatId: number) => void;
  /** Bulk-select mode: clicking toggles a checkbox instead of opening the chat. */
  selectionMode?: boolean;
  checked?: boolean;
  selectable?: boolean;
  onSelectToggle?: (chatId: number, shift: boolean) => void;
}

export const ChatListItem = memo(({
  chat,
  isSelected,
  isFavorite,
  isHighlighted,
  onChatClick,
  onContextMenu,
  selectionMode,
  checked,
  selectable = true,
  onSelectToggle,
}: ChatListItemProps) => {
  const { t } = useTranslation();
  const handleClick = useCallback((e: React.MouseEvent) => {
    if (selectionMode) {
      if (selectable) onSelectToggle?.(chat.id, e.shiftKey);
      return;
    }
    onChatClick(chat.id);
  }, [onChatClick, chat.id, selectionMode, selectable, onSelectToggle]);

  const language = useLanguageStore((s) => s.language);
  const time = chat.lastMessageDate ? formatChatTime(chat.lastMessageDate, language, t('chat_yesterday')) : '';
  const preview = previewOf(chat.lastMessage, chat.lastMessageMedia, (k) => t(k as TranslationKey));
  const isPinned = useChatOrganizerStore((s) => s.pinned.includes(chat.id));

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    onContextMenu(e, chat.id);
  }, [onContextMenu, chat.id]);

  const classNames = [
    'chat-item',
    isSelected ? 'selected' : '',
    isFavorite ? 'favorite' : '',
    isHighlighted ? 'keyboard-highlighted' : '',
    selectionMode ? 'selection-mode' : '',
    selectionMode && checked ? 'checked' : '',
    selectionMode && !selectable ? 'not-selectable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classNames}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
    >
      {selectionMode && (
        <span className={`chat-select-box${checked ? ' on' : ''}`} aria-checked={!!checked} role="checkbox">
          {checked && (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          )}
        </span>
      )}
      <div className="chat-avatar">
        {chat.avatarPath ? (
          <img
            src={convertFileSrc(chat.avatarPath)}
            alt={chat.title}
            className="avatar-image"
          />
        ) : (
          <span className="avatar-placeholder">
            {chat.title.substring(0, 1).toUpperCase()}
          </span>
        )}
      </div>
      <div className="chat-info">
        <div className="chat-info-top">
          <div className="chat-title-row">
            {chat.isForum && (
              <span className="chat-forum-badge" title={t('forum_group')}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                  <line x1="9" y1="10" x2="15" y2="10" />
                  <line x1="9" y1="14" x2="13" y2="14" />
                </svg>
              </span>
            )}
            <div className="chat-title">{chat.title}</div>
            {isPinned && (
              <svg className="chat-pin-mark" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-label={t('topic_pinned')} style={{ flexShrink: 0, opacity: 0.55, marginLeft: 4 }}>
                <path d="M16 3a1 1 0 0 1 .7 1.7L15 6.4V11l2.7 2.7a1 1 0 0 1-.7 1.7h-4v5.6a1 1 0 0 1-2 0v-5.6H7a1 1 0 0 1-.7-1.7L9 11V6.4L7.3 4.7A1 1 0 0 1 8 3z" />
              </svg>
            )}
          </div>
          <div className="chat-meta-right">
            <div className="chat-time">{time}</div>
          </div>
        </div>
        <div className="chat-info-bottom">
          <div className="chat-preview">
            {preview ? (
              <>
                {chat.lastMessageOutgoing ? <span className="preview-sender">{t('chat_you')}: </span>
                  : chat.lastMessageSender ? <span className="preview-sender">{chat.lastMessageSender}: </span> : null}
                {preview}
              </>
            ) : t('no_messages')}
          </div>
          {chat.unreadCount > 0 && (
            <div className={`unread-count${chat.isMuted ? ' muted' : ''}`}>
              {chat.unreadCount > 999 ? '999+' : chat.unreadCount}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
