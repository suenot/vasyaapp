import { createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import { Portal } from '@solidjs/web';
import { invoke } from '../../transport';
import { useChatAvatar } from '../../data/chatAvatars';
import { syncedChats } from '../../data/sync';
import { useChatsStore } from '../../store/chatsStore';
import type { Chat } from '../../types/telegram';
import { t } from '../../i18n';
import { focusOnMount } from '../../ui/focus';
import './ForwardDialog.css';

interface ForwardDialogProps {
  accountId: string;
  fromChatId: number;
  messageIds: number[];
  onClose: () => void;
  onForwarded?: () => void;
}

const AVATAR_COLORS = [
  '#E17076', '#7BC862', '#E5CA77', '#65AADD',
  '#A695E7', '#EE7AE6', '#6EC9CB', '#FAA774',
];

function getAvatarColor(id: number): string {
  return AVATAR_COLORS[Math.abs(id) % AVATAR_COLORS.length];
}

function getInitial(title: string): string {
  return title.trim()[0]?.toUpperCase() || '?';
}

export const ForwardDialog = (props: ForwardDialogProps) => {
  const chatsStore = useChatsStore();
  const [search, setSearch] = createSignal('');
  const [forwarding, setForwarding] = createSignal(false);
  const [status, setStatus] = createSignal<'idle' | 'success' | 'error'>('idle');

  // Escape to close
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); props.onClose(); }
  };
  window.addEventListener('keydown', onKey, true);
  // Prevent body scroll while open
  document.body.style.overflow = 'hidden';
  onCleanup(() => {
    window.removeEventListener('keydown', onKey, true);
    document.body.style.overflow = '';
  });

  const filteredChats = createMemo(() => {
    // The sync feed is the chat list when it runs (it does not fill chatsStore); otherwise
    // read the proxy (not getChats, which reads the untracked shadow state)
    // so chats that arrive while the dialog is open show up.
    const chats: Chat[] = syncedChats(props.accountId) ?? chatsStore.chatsByAccount[props.accountId] ?? [];
    const q = search().trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.username && c.username.toLowerCase().includes(q))
    );
  });

  const handleForward = async (toChatId: number) => {
    if (forwarding()) return;
    setForwarding(true);
    try {
      await invoke('forward_messages', {
        accountId: props.accountId,
        fromChatId: props.fromChatId,
        toChatId,
        messageIds: props.messageIds,
      });
      setStatus('success');
      setTimeout(() => {
        props.onForwarded?.();
        props.onClose();
      }, 600);
    } catch (err) {
      console.error('Forward failed:', err);
      setStatus('error');
      setTimeout(() => setStatus('idle'), 1500);
      setForwarding(false);
    }
  };

  return (
    <Portal>
      <div class="forward-dialog-overlay" onClick={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
        <div class="forward-dialog">
          {/* Header */}
          <div class="forward-dialog-header">
            <span class="forward-dialog-title">{t('forward_to')}</span>
            <button class="forward-dialog-close" onClick={() => props.onClose()} aria-label={t('close')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Search */}
          <div class="forward-dialog-search-wrapper">
            <input
              class="forward-dialog-search"
              type="text"
              placeholder={t('search_chats')}
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              ref={focusOnMount}
            />
          </div>

          {/* Status banner */}
          <Show when={status() === 'success'}>
            <div class="forward-dialog-status forward-dialog-status-success">{t('forwarded')}</div>
          </Show>
          <Show when={status() === 'error'}>
            <div class="forward-dialog-status forward-dialog-status-error">{t('forward_failed')}</div>
          </Show>

          {/* Chat list */}
          <div class="forward-dialog-list">
            <For each={filteredChats()} keyed={(chat) => chat.id}>
              {(chat) => {
                const avatar = useChatAvatar(() => props.accountId, chat, { whenVisible: true });
                return (
                <button
                  class="forward-dialog-item"
                  onClick={() => handleForward(chat().id)}
                  disabled={forwarding()}
                >
                  <div class="forward-dialog-avatar-wrapper" ref={avatar.ref}>
                    <Show
                      when={avatar.src()}
                      fallback={
                        <div
                          class="forward-dialog-avatar forward-dialog-avatar-initial"
                          style={{ 'background-color': getAvatarColor(chat().id) }}
                        >
                          {getInitial(chat().title)}
                        </div>
                      }
                    >
                      {(src) => <img class="forward-dialog-avatar" src={src()} alt="" />}
                    </Show>
                  </div>
                  <div class="forward-dialog-info">
                    <span class="forward-dialog-name">{chat().title}</span>
                    <Show when={chat().username}>
                      <span class="forward-dialog-username">@{chat().username}</span>
                    </Show>
                  </div>
                </button>
                );
              }}
            </For>
            <Show when={filteredChats().length === 0}>
              <div class="forward-dialog-empty">{t('no_chats_found')}</div>
            </Show>
          </div>
        </div>
      </div>
    </Portal>
  );
};
