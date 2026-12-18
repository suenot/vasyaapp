import { createMemo, createSignal, Show } from 'solid-js';
import { convertFileSrc } from '../../transport';
import { Chat } from '../../types/telegram';
import { t, TranslationKey } from '../../i18n';
import { AvatarViewer } from './AvatarViewer';
import { ChatTranslationSettings } from './ChatTranslationSettings';
import { PhoneLine } from './PhoneLine';
import { providerRawChatId } from '../../transport/providers';
import { contactPhone } from '../../utils/phoneFormat';
import { ExtensionSlot } from '../../extensions/ExtensionSlot';
import { chatContext } from '../../extensions/context';
import { chatLabel } from '../../extensions/store';
import { sameLabel } from '../../extensions/titles';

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

export const ChatInfoPanel = (props: ChatInfoPanelProps) => {
  const avatarSrc = () => (props.chat.avatarPath ? convertFileSrc(props.chat.avatarPath) : null);
  const typeLabel = () => (TYPE_LABEL_KEYS[props.chat.chatType] ? t(TYPE_LABEL_KEYS[props.chat.chatType]) : props.chat.chatType);
  const [showAvatarViewer, setShowAvatarViewer] = createSignal(false);
  const label = createMemo(() => chatLabel(props.accountId, props.chat), { equals: sameLabel });
  const phone = () => contactPhone(providerRawChatId(props.accountId, props.chat.id), props.chat.title, props.chat.chatType) ?? label()?.phone ?? null;

  return (
    <div class="chat-info-panel">
      <div class="chat-info-panel-header">
        <h3>{t('chat_info')}</h3>
        <button class="icon-button" onClick={() => props.onClose()} title={t('close')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <div class="chat-info-panel-body">
        <div
          class="chat-info-avatar"
          style={{ 'cursor': avatarSrc() ? 'pointer' : 'default' }}
          onClick={() => { if (avatarSrc()) setShowAvatarViewer(true); }}
          title={avatarSrc() ? t('photo_viewer') : undefined}
        >
          <Show when={avatarSrc()} fallback={props.chat.title.charAt(0).toUpperCase()}>
            {(src) => <img src={src()} alt={props.chat.title} />}
          </Show>
        </div>
        <div class="chat-info-details">
          <div class="chat-info-title" title={label() && label()!.title !== props.chat.title ? props.chat.title : undefined}>{label()?.title ?? props.chat.title}</div>
          <Show when={label()?.subtitle}>{(subtitle) => <div class="chat-info-subtitle">{subtitle()}</div>}</Show>
          <Show when={props.chat.username}><div class="chat-info-username">@{props.chat.username}</div></Show>
          <div class="chat-info-type">{typeLabel()}</div>
        </div>
        <Show when={`${props.accountId}:${props.chat.id}`} keyed>
          {(_key) => <ChatTranslationSettings accountId={props.accountId} chatId={props.chat.id} />}
        </Show>
        <div class="chat-info-section">
          <div class="chat-info-section-title">{t('details')}</div>
          <div class="chat-info-row">
            <span class="chat-info-row-label">{t('type')}</span>
            <span class="chat-info-row-value">{typeLabel()}</span>
          </div>
          <Show when={props.chat.username}>
            <div class="chat-info-row">
              <span class="chat-info-row-label">{t('username')}</span>
              <span class="chat-info-row-value">@{props.chat.username}</span>
            </div>
          </Show>
          <Show when={phone()}>
            {(number) => (
              <div class="chat-info-row">
                <span class="chat-info-row-label">{t('phone')}</span>
                <span class="chat-info-row-value"><PhoneLine phone={number()} /></span>
              </div>
            )}
          </Show>
          <div class="chat-info-row">
            <span class="chat-info-row-label">{t('id')}</span>
            <span class="chat-info-row-value">{props.chat.id}</span>
          </div>
        </div>
        <ExtensionSlot name="chat-info" context={chatContext(props.accountId, props.chat)} />
      </div>

      <Show when={showAvatarViewer()}>
        <AvatarViewer
          chatId={props.chat.id}
          chatTitle={props.chat.title}
          accountId={props.accountId}
          initialPhotoSrc={avatarSrc() || undefined}
          onClose={() => setShowAvatarViewer(false)}
        />
      </Show>
    </div>
  );
};
