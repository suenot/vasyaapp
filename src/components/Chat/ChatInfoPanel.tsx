import { useState } from 'react';
import { convertFileSrc } from '../../transport';
import { Chat } from '../../types/telegram';
import { useTranslation, TranslationKey } from '../../i18n';
import { AvatarViewer } from './AvatarViewer';
import { ChatTranslationSettings } from './ChatTranslationSettings';

interface ChatInfoPanelProps {
  chat: Chat;
  accountId: string;
  onClose: () => void;
}

const TYPE_LABEL_KEYS: Record<string, TranslationKey> = {
  user: 'chat_type_user',
  group: 'chat_type_group',
  channel: 'chat_type_channel',
};

export const ChatInfoPanel = ({ chat, accountId, onClose }: ChatInfoPanelProps) => {
  const { t } = useTranslation();
  const avatarSrc = chat.avatarPath ? convertFileSrc(chat.avatarPath) : null;
  const initial = chat.title.charAt(0).toUpperCase();
  const typeLabel = TYPE_LABEL_KEYS[chat.chatType] ? t(TYPE_LABEL_KEYS[chat.chatType]) : chat.chatType;
  const [showAvatarViewer, setShowAvatarViewer] = useState(false);

  return (
    <div class="chat-info-panel">
      <div class="chat-info-panel-header">
        <h3>{t('chat_info')}</h3>
        <button class="icon-button" onClick={onClose} title={t('close')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <div class="chat-info-panel-body">
        <div
          class="chat-info-avatar"
          style={{ 'cursor': avatarSrc ? 'pointer' : 'default' }}
          onClick={() => { if (avatarSrc) setShowAvatarViewer(true); }}
          title={avatarSrc ? t('photo_viewer') : undefined}
        >
          {avatarSrc ? <img src={avatarSrc} alt={chat.title} /> : initial}
        </div>
        <div class="chat-info-details">
          <div class="chat-info-title">{chat.title}</div>
          {chat.username && <div class="chat-info-username">@{chat.username}</div>}
          <div class="chat-info-type">{typeLabel}</div>
        </div>
        <ChatTranslationSettings key={`${accountId}:${chat.id}`} accountId={accountId} chatId={chat.id} />
        <div class="chat-info-section">
          <div class="chat-info-section-title">{t('details')}</div>
          <div class="chat-info-row">
            <span class="chat-info-row-label">{t('type')}</span>
            <span class="chat-info-row-value">{typeLabel}</span>
          </div>
          {chat.username && (
            <div class="chat-info-row">
              <span class="chat-info-row-label">{t('username')}</span>
              <span class="chat-info-row-value">@{chat.username}</span>
            </div>
          )}
          <div class="chat-info-row">
            <span class="chat-info-row-label">{t('id')}</span>
            <span class="chat-info-row-value">{chat.id}</span>
          </div>
        </div>
      </div>

      {showAvatarViewer && (
        <AvatarViewer
          chatId={chat.id}
          chatTitle={chat.title}
          accountId={accountId}
          initialPhotoSrc={avatarSrc || undefined}
          onClose={() => setShowAvatarViewer(false)}
        />
      )}
    </div>
  );
};
