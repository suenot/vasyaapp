import { createMemo, createSignal, For, onCleanup, onSettled, Show } from 'solid-js';
import { t } from '../../i18n';
import { useFolderStore } from '../../store/folderStore';
import { useMuteStore } from '../../store/muteStore';

interface ChatContextMenuProps {
  x: number;
  y: number;
  chatId: number;
  chatType?: 'user' | 'group' | 'channel';
  chatTitle?: string;
  unreadCount?: number;
  isFavorite: boolean;
  isPinned?: boolean;
  isArchived?: boolean;
  /** Open the chat and show its profile (the info panel). */
  onViewProfile?: (chatId: number) => void;
  onTogglePin?: (chatId: number) => void;
  onToggleArchive?: (chatId: number) => void;
  onToggleFavorite: (chatId: number) => void;
  onMarkAsRead?: (chatId: number) => void;
  onDelete?: (chatId: number) => void;
  /** Enter bulk-select mode with this chat checked (channels and groups only). */
  onSelect?: (chatId: number) => void;
  onClose: () => void;
}

const MENU_WIDTH = 220;
const VIEWPORT_PADDING = 8;

export const ChatContextMenu = (props: ChatContextMenuProps) => {
  const [showFolders, setShowFolders] = createSignal(false);
  const folderState = useFolderStore();
  const mute = useMuteStore();
  const isMuted = () => mute.mutedChats.has(props.chatId);
  let menu: HTMLDivElement | undefined;
  let submenu: HTMLDivElement | undefined;

  // Calculate position to stay within viewport
  const position = createMemo(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let posX = props.x;
    let posY = props.y;

    if (posX + MENU_WIDTH > vw - VIEWPORT_PADDING) {
      posX = vw - MENU_WIDTH - VIEWPORT_PADDING;
    }
    if (posX < VIEWPORT_PADDING) posX = VIEWPORT_PADDING;

    // Estimate menu height (~400px max)
    const estimatedHeight = 400;
    if (posY + estimatedHeight > vh - VIEWPORT_PADDING) {
      posY = vh - estimatedHeight - VIEWPORT_PADDING;
    }
    if (posY < VIEWPORT_PADDING) posY = VIEWPORT_PADDING;

    return { left: posX, top: posY };
  });

  // Close on click outside and on Escape
  const handleClick = (e: MouseEvent) => {
    if (menu?.contains(e.target as Node)) return;
    if (submenu?.contains(e.target as Node)) return;
    props.onClose();
  };
  const handleKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); props.onClose(); }
  };
  document.addEventListener('mousedown', handleClick);
  window.addEventListener('keydown', handleKey, true);
  onCleanup(() => {
    document.removeEventListener('mousedown', handleClick);
    window.removeEventListener('keydown', handleKey, true);
  });

  // Adjust position after render
  onSettled(() => {
    if (!menu) return;
    const rect = menu.getBoundingClientRect();
    const vh = window.innerHeight;
    if (rect.bottom > vh - VIEWPORT_PADDING) {
      menu.style.top = `${vh - rect.height - VIEWPORT_PADDING}px`;
    }
  });

  const isChatInFolder = (folderId: string) =>
    folderState.folders.find((f) => f.id === folderId)?.includedChatIds.includes(props.chatId) ?? false;

  const handleFolderToggle = (folderId: string) => {
    const store = useFolderStore.getState();
    if (isChatInFolder(folderId)) {
      store.removeChatFromFolder(folderId, props.chatId);
    } else {
      store.addChatToFolder(folderId, props.chatId);
    }
  };

  const isChannel = () => props.chatType === 'channel';
  const isGroup = () => props.chatType === 'group';

  // Determine destructive action label
  const leaveLabel = () => {
    if (isChannel()) return t('chat_leave_channel');
    if (isGroup()) return t('chat_leave_group');
    return t('chat_delete');
  };

  const run = (action: () => void) => () => {
    action();
    props.onClose();
  };

  return (
    <div ref={(el) => { menu = el; }} class="context-menu" style={{ 'left': `${position().left}px`, 'top': `${position().top}px` }}>
      {/* View profile */}
      <Show when={props.onViewProfile}>
        <button class="context-menu-item" onClick={run(() => props.onViewProfile?.(props.chatId))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          {t('chat_view_profile')}
        </button>
      </Show>

      {/* Pin / Unpin */}
      <button class="context-menu-item" onClick={run(() => props.onTogglePin?.(props.chatId))}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="17" x2="12" y2="22" />
          <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z" />
        </svg>
        {props.isPinned ? t('chat_unpin') : t('chat_pin')}
      </button>

      {/* Add to Favorites / Remove from Favorites */}
      <button class="context-menu-item" onClick={run(() => props.onToggleFavorite(props.chatId))}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill={props.isFavorite ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
        {props.isFavorite ? t('remove_from_favorites') : t('add_to_favorites')}
      </button>

      {/* Mute / Unmute */}
      <button class="context-menu-item" onClick={run(() => useMuteStore.getState().toggleMute(props.chatId))}>
        <Show when={isMuted()} fallback={
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="23" y1="9" x2="17" y2="15" />
            <line x1="17" y1="9" x2="23" y2="15" />
          </svg>
        }>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        </Show>
        {isMuted() ? t('unmute') : t('mute')}
      </button>

      {/* Mark As Read */}
      <Show when={(props.unreadCount ?? 0) > 0}>
        <button class="context-menu-item" onClick={run(() => props.onMarkAsRead?.(props.chatId))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 11 12 14 22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          {t('chat_mark_read')}
        </button>
      </Show>

      {/* Archive */}
      <button class="context-menu-item" onClick={run(() => props.onToggleArchive?.(props.chatId))}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="21 8 21 21 3 21 3 8" />
          <rect x="1" y="3" width="22" height="5" />
          <line x1="10" y1="12" x2="14" y2="12" />
        </svg>
        {props.isArchived ? t('chat_unarchive') : t('chat_archive')}
      </button>

      {/* Add to folder */}
      <Show when={folderState.folders.length > 0}>
        <div
          class="context-menu-item context-menu-submenu-trigger"
          onMouseEnter={() => setShowFolders(true)}
          onMouseLeave={() => setShowFolders(false)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
          <span style={{ 'flex': 1 }}>{t('add_to_folder')}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>

          <Show when={showFolders()}>
            <div ref={(el) => { submenu = el; }} class="context-menu context-submenu">
              <For each={folderState.folders} keyed={(folder) => folder.id}>
                {(folder) => (
                  <button
                    class="context-menu-item"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFolderToggle(folder().id);
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <Show when={isChatInFolder(folder().id)}><polyline points="9 11 12 14 22 4" /></Show>
                    </svg>
                    {folder().name}
                  </button>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>

      {/* Divider before destructive action */}
      <div class="context-menu-divider" />

      <Show when={props.onSelect && (isChannel() || isGroup())}>
        <button class="context-menu-item" onClick={run(() => props.onSelect?.(props.chatId))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 11 12 14 22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          {t('bulk_context_select')}
        </button>
      </Show>

      {/* Leave / Delete */}
      <button class="context-menu-item context-menu-item--danger" onClick={run(() => props.onDelete?.(props.chatId))}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <Show when={isChannel() || isGroup()} fallback={
            <>
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </>
          }>
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </Show>
        </svg>
        {leaveLabel()}
      </button>
    </div>
  );
};
