import { createMemo, createSignal, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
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
import { useChatAvatar } from '../../data/chatAvatars';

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

const svg = (children: JSX.Element) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{children}</svg>
);

const ICONS = {
  phone: () => svg(<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />),
  at: () => svg(<><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 006 0v-1a10 10 0 10-3.92 7.94" /></>),
  type: () => svg(<><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></>),
  id: () => svg(<><line x1="4" y1="9" x2="20" y2="9" /><line x1="4" y1="15" x2="20" y2="15" /><line x1="10" y1="3" x2="8" y2="21" /><line x1="16" y1="3" x2="14" y2="21" /></>),
};

/** One Telegram-style info line: an icon, the value, and what the value is under it. */
const InfoRow = (props: { icon: () => JSX.Element; label: string; children: JSX.Element }) => (
  <div class="chat-info-row">
    <span class="chat-info-row-icon" aria-hidden="true">{props.icon()}</span>
    <div class="chat-info-row-text">
      <span class="chat-info-row-value">{props.children}</span>
      <span class="chat-info-row-label">{props.label}</span>
    </div>
  </div>
);

export const ChatInfoPanel = (props: ChatInfoPanelProps) => {
  const avatar = useChatAvatar(() => props.accountId, () => props.chat);
  const avatarSrc = () => avatar.src() ?? null;
  const typeLabel = () => (TYPE_LABEL_KEYS[props.chat.chatType] ? t(TYPE_LABEL_KEYS[props.chat.chatType]) : props.chat.chatType);
  const [showAvatarViewer, setShowAvatarViewer] = createSignal(false);
  const label = createMemo(() => chatLabel(props.accountId, props.chat), { equals: sameLabel });
  const phone = () => contactPhone(providerRawChatId(props.accountId, props.chat.id), props.chat.title, props.chat.chatType, props.chat.phone) ?? label()?.phone ?? null;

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
        <div class="chat-info-hero">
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
          <div class="chat-info-title" title={label() && label()!.title !== props.chat.title ? props.chat.title : undefined}>{label()?.title ?? props.chat.title}</div>
          <div class="chat-info-status">{label()?.subtitle ?? typeLabel()}</div>
        </div>

        <div class="chat-info-section chat-info-list">
          <Show when={phone()}>
            {(number) => (
              <InfoRow icon={ICONS.phone} label={t('phone')}><PhoneLine phone={number()} /></InfoRow>
            )}
          </Show>
          <Show when={props.chat.username}>
            <InfoRow icon={ICONS.at} label={t('username')}>@{props.chat.username}</InfoRow>
          </Show>
          {/* the status line already says the type unless an extension replaced it */}
          <Show when={label()?.subtitle}>
            <InfoRow icon={ICONS.type} label={t('type')}>{typeLabel()}</InfoRow>
          </Show>
          <InfoRow icon={ICONS.id} label={t('id')}>{props.chat.id}</InfoRow>
        </div>

        <Show when={`${props.accountId}:${props.chat.id}`} keyed>
          {(_key) => <ChatTranslationSettings accountId={props.accountId} chatId={props.chat.id} />}
        </Show>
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
