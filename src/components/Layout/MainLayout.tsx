import { createEffect, createMemo, createSignal, onCleanup, Show } from 'solid-js';
import { invoke } from '../../transport';
import { syncedChats } from '../../data/sync';
import { mergeChats } from '../../data/model';
import { chatFromGlobalResult, chatFromMessageResult, resolveChat, type FoundChat } from '../../data/searchChat';
import { AccountSettings } from '../Settings/AccountSettings';
import { MyQrCode } from '../Profile/MyQrCode';
import { InstallApp } from './InstallApp';
import { AccountSwitcher } from '../Accounts/AccountSwitcher';
import { MessageList, MessageListHandle } from '../Messages/MessageList';
import { prioritizeChat } from '../../hooks/useMediaQueue';
import { ChatList, ChatHeader, ChatHeaderHandle, ChatContextMenu, ChatInfoPanel, ChatFilters, TopicList, BulkLeaveBar, BulkLeaveDialog } from '../Chat';
import { NewChatButton } from '../Chat/NewChatButton';
import { useSettingsStore } from '../../store/settingsStore';
import { useAccountsStore } from '../../store/accountsStore';
import { useChatsStore } from '../../store/chatsStore';
import { useConnectionStore } from '../../store/connectionStore';
import { useDebounce } from '../../hooks/useDebounce';
import { useTauriEvent } from '../../hooks/useTauriEvent';
import { useNotifications } from '../../hooks/useNotifications';
import { useHotkeysStore } from '../../store/hotkeysStore';
import { useMuteStore } from '../../store/muteStore';
import { useChatOrganizerStore } from '../../store/chatOrganizerStore';
import { useSelectionStore } from '../../store/selectionStore';
import { useFolderStore, BUILTIN_TAB_IDS, ChatFolder } from '../../store/folderStore';
import { useChatSelectionStore } from '../../store/chatSelectionStore';
import { Chat, ForumTopic, GlobalSearchResult, GlobalMessageResult } from '../../types/telegram';
import { t } from '../../i18n';
import { parseRoute, routePath, type Route } from '../../utils/route';
import { SidebarResizer, SIDEBAR_DEFAULT_WIDTH, CHAT_MIN_WIDTH, RAIL_WIDTH, clampSidebarWidth } from './SidebarResizer';
import { PaneResizer, clampWidth } from './PaneResizer';
import { AgentDock, type DockSees } from '../AgentDock/AgentDock';
import { createAgentLink, type AgentLink, type FocusSource } from '../../agent/link';
import { showCommand } from '../../agent/route';
import { activePageId, pageById, setActivePageId, setPages } from '../../agent/pages';
import { PageView } from '../Pages/PageView';
import { agentApi, agentToken } from '../../agent/client';
import { isToggleChord } from '../../agent/keys';
import { Icon } from '../UI/Icon';
import { isPublicKind } from '../../transport/automationNetworks';
import { providerRawChatId } from '../../transport/providers';
import './MainLayout.css';

/** The chat info column (px). */
const INFO_DEFAULT_WIDTH = 360;
const INFO_MIN_WIDTH = 300;
const INFO_MAX_WIDTH = 560;

type FolderChatType = 'contacts' | 'non_contacts' | 'groups' | 'channels' | 'bots';

const isBot = (chat: Chat) => !!chat.username?.toLowerCase().includes('bot');

/** Does a custom folder hold this chat (explicit ids first, then chat-type rules)? */
function folderHasChat(folder: ChatFolder, chat: Chat): boolean {
  if (folder.excludedChatIds.includes(chat.id)) return false;
  if (folder.includedChatIds.includes(chat.id)) return true;

  let chatType: FolderChatType = 'non_contacts';
  if (chat.chatType === 'user') {
    chatType = isBot(chat) ? 'bots' : 'contacts';
  } else if (chat.chatType === 'group') {
    chatType = 'groups';
  } else if (chat.chatType === 'channel') {
    chatType = 'channels';
  }

  if (folder.excludedChatTypes.includes(chatType)) return false;
  if (folder.includedChatTypes.includes(chatType)) return true;
  return false;
}

/**
 * Does the tab `filterId` show this chat? `unknownTab` is the answer for an id that is
 * neither built in nor a folder (the list shows everything, folder actions touch nothing).
 */
function tabHasChat(filterId: string, chat: Chat, favorites: Set<number>, folders: ChatFolder[], unknownTab: boolean): boolean {
  switch (filterId) {
    case 'all': return true;
    case 'contacts': return chat.chatType === 'user' && !isBot(chat);
    case 'chats': return chat.chatType === 'group' || chat.chatType === 'channel';
    case 'favorites': return favorites.has(chat.id);
    default: {
      const folder = folders.find((f) => f.id === filterId);
      return folder ? folderHasChat(folder, chat) : unknownTab;
    }
  }
}

export const MainLayout = () => {
  const accountsState = useAccountsStore();
  const activeAccountId = () => accountsState.activeAccountId;
  const activeAccount = createMemo(() => accountsState.accounts.find((a) => a.id === accountsState.activeAccountId) ?? null);
  // People, channels and messages beyond the list are searched on the server for Telegram only.
  const remoteSearch = () => (activeAccount()?.kind ?? 'telegram') === 'telegram';
  const setCachedChats = (accountId: string, list: Chat[]) => useChatsStore.getState().setChats(accountId, list);
  const feedHas = (accountId: string | null) => !!accountId && !!syncedChats(accountId);

  const initialAccountId = useAccountsStore.getState().activeAccountId;
  const [chats, setChats] = createSignal<Chat[]>(
    initialAccountId ? useChatsStore.getState().getChats(initialAccountId) || [] : [],
  );
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal('');
  // Web: the address names the open account, chat and topic; main.tsx has already switched to the
  // address's account. The desktop window has no address bar.
  const routed = !('__TAURI_INTERNALS__' in window);
  const startRoute: Route = routed ? parseRoute(location.pathname) : {};
  // The chat to open once its account is active: from the address, back/forward or a notification.
  let routeTarget: Route | null = startRoute.accountId && startRoute.accountId === initialAccountId ? startRoute : null;
  const [selectedChatId, setSelectedChatId] = createSignal<number | null>(routeTarget?.chatId ?? null);
  // An agent page from the address (/p/<id>) covers the chats until an account or a chat is chosen.
  if (startRoute.pageId) setActivePageId(startRoute.pageId);
  const [showSettings, setShowSettings] = createSignal(false);
  const [showMyQr, setShowMyQr] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal('');
  const [activeFilter, setActiveFilter] = createSignal<string>('all');
  const settings = useSettingsStore();
  const [sidebarWidth, setSidebarWidth] = createSignal<number>((() => {
    const saved = Number(localStorage.getItem('sidebarWidth'));
    return saved > 0 ? clampSidebarWidth(saved) : SIDEBAR_DEFAULT_WIDTH;
  })());
  const changeSidebarWidth = (width: number) => {
    setSidebarWidth(width);
    localStorage.setItem('sidebarWidth', String(width));
  };
  // The chat info column: its own width, remembered; it gives way before the chat does.
  const clampInfoWidth = (width: number) =>
    clampWidth(width, INFO_MIN_WIDTH, Math.min(INFO_MAX_WIDTH, window.innerWidth - RAIL_WIDTH - sidebarWidth() - CHAT_MIN_WIDTH));
  const [infoWidth, setInfoWidth] = createSignal<number>((() => {
    const saved = Number(localStorage.getItem('chatInfoWidth'));
    return saved > 0 ? Math.min(INFO_MAX_WIDTH, Math.max(INFO_MIN_WIDTH, saved)) : INFO_DEFAULT_WIDTH;
  })());
  const changeInfoWidth = (width: number) => {
    setInfoWidth(width);
    localStorage.setItem('chatInfoWidth', String(width));
  };
  // A narrower window must not leave the chat squeezed out.
  const onResize = () => {
    setSidebarWidth((w) => clampSidebarWidth(w));
    setInfoWidth((w) => clampInfoWidth(w));
  };
  window.addEventListener('resize', onResize);
  onCleanup(() => window.removeEventListener('resize', onResize));

  const folderState = useFolderStore();
  const [favorites, setFavorites] = createSignal<Set<number>>((() => {
    const saved = localStorage.getItem('favorites');
    return saved ? new Set<number>(JSON.parse(saved)) : new Set<number>();
  })());
  // `chat`: the row's own copy, for search hits that are not in the dialog list.
  const [contextMenu, setContextMenu] = createSignal<{ x: number; y: number; chatId: number; chat?: Chat } | null>(null);
  // A chat opened from search that is not a dialog (yet): a person or channel found by name.
  const [foundChat, setFoundChat] = createSignal<FoundChat | null>(null);
  // Chat awaiting "leave / delete" confirmation from the context menu.
  const [leaveTarget, setLeaveTarget] = createSignal<{ id: number; title: string } | null>(null);
  const [leaveError, setLeaveError] = createSignal('');
  // Bulk leave: selection lives in chatSelectionStore; this opens the confirm/progress dialog.
  const chatSelection = useChatSelectionStore();
  const [bulkDialog, setBulkDialog] = createSignal(false);
  const [highlightedMessageId, setHighlightedMessageId] = createSignal<number | null>(null);
  const [showChatInfo, setShowChatInfo] = createSignal(false);
  const [isSearchExpanded, setIsSearchExpanded] = createSignal(false);
  const [selectedTopic, setSelectedTopic] = createSignal<ForumTopic | null>(null);
  // A topic named by the address, opened as soon as the forum's topic list has it.
  const [pendingTopicId, setPendingTopicId] = createSignal<number | null>(routeTarget?.topicId ?? null);
  const openTopic = (topic: ForumTopic | null) => {
    setSelectedTopic(topic);
    setPendingTopicId(null);
  };
  let messageList: MessageListHandle | undefined;
  let searchInput: HTMLInputElement | undefined;
  let chatHeader: ChatHeaderHandle | undefined;
  let chatListEl: HTMLDivElement | undefined;
  const [highlightedIndex, setHighlightedIndex] = createSignal(-1);

  // Native OS notifications for incoming messages
  useNotifications(selectedChatId);

  const debouncedSearch = useDebounce(searchQuery, 200);

  // Global search state
  const [globalResults, setGlobalResults] = createSignal<GlobalSearchResult[]>([]);
  const [globalLoading, setGlobalLoading] = createSignal(false);
  const [globalSearchLimit, setGlobalSearchLimit] = createSignal(5);

  // Cross-chat message search state
  const [messageResults, setMessageResults] = createSignal<GlobalMessageResult[]>([]);
  const [messagesLoading, setMessagesLoading] = createSignal(false);

  // Streaming buffer for chat-loaded events; flushed to the screen once per frame.
  const chatIdsSet = new Set<number>();
  const loadedChatsArr: Chat[] = [];
  let flushFrame = 0;
  // Coalesce background avatar updates: many `chat-avatar-updated` events per
  // second are merged into a single state update per animation frame.
  let pendingAvatars = new Map<number, string>();
  let avatarFrame = 0;

  useTauriEvent<Chat & { accountId?: string }>('chat-loaded', (chat) => {
    // A slow load of the account we just left must not leak into the one on screen.
    if (chat.accountId && chat.accountId !== activeAccountId()) return;
    if (chatIdsSet.has(chat.id)) return;
    chatIdsSet.add(chat.id);
    loadedChatsArr.push(chat);

    // First chat arriving proves the connection is alive
    if (chatIdsSet.size === 1) {
      useConnectionStore.getState().setConnected();
    }

    // Batch: one state update per animation frame instead of per event
    if (!flushFrame) {
      flushFrame = requestAnimationFrame(() => {
        flushFrame = 0;
        // The server's change feed owns the list once it has the account.
        if (!feedHas(activeAccountId())) setChats([...loadedChatsArr]);
        setLoading(false);
      });
    }
  });

  // Handle avatar updates from background downloads (batched per frame)
  useTauriEvent<{ chatId: number; avatarPath: string; accountId?: string }>('chat-avatar-updated', (evt) => {
    if (evt.accountId && evt.accountId !== activeAccountId()) return;
    const idx = loadedChatsArr.findIndex((c) => c.id === evt.chatId);
    if (idx !== -1) {
      loadedChatsArr[idx] = { ...loadedChatsArr[idx], avatarPath: evt.avatarPath };
    }
    pendingAvatars.set(evt.chatId, evt.avatarPath);
    if (!avatarFrame) {
      avatarFrame = requestAnimationFrame(() => {
        avatarFrame = 0;
        const pending = pendingAvatars;
        pendingAvatars = new Map();
        setChats((prev) => prev.map((c) =>
          pending.has(c.id) ? { ...c, avatarPath: pending.get(c.id)! } : c
        ));
      });
    }
  });

  useTauriEvent<number | { accountId?: string; count?: number }>('chats-loading-complete', (done) => {
    if (typeof done === 'object' && done?.accountId && done.accountId !== activeAccountId()) return;
    const finish = () => {
      setLoading(false);
      setError('');
    };
    const account = activeAccount();
    if (!account || feedHas(account.id)) return finish();
    const accountId = account.id;
    const count = typeof done === 'number' ? done : done?.count;
    if (count !== undefined && loadedChatsArr.length < count) {
      // Some streamed chats were lost on the way (a burst larger than the server's event buffer):
      // the server's list is complete, so take it whole.
      invoke<Chat[]>('get_cached_chats', { accountId })
        .then((all) => {
          if (useAccountsStore.getState().activeAccountId !== accountId || !all || all.length <= loadedChatsArr.length) return;
          chatIdsSet.clear();
          loadedChatsArr.length = 0;
          for (const chat of all) {
            chatIdsSet.add(chat.id);
            loadedChatsArr.push(chat);
          }
          setChats([...loadedChatsArr]);
          setCachedChats(accountId, [...loadedChatsArr]);
        })
        .catch(() => {})
        .finally(finish);
      return;
    }
    // A copy: loadedChatsArr is the shared streaming buffer, cleared and refilled on every account
    // switch. Storing it by reference made every account's cache the same list (chats of one account
    // showed under another).
    setCachedChats(accountId, [...loadedChatsArr]);
    finish();
  });

  // Keep the chat list reactive to incoming messages even when the chat is not
  // open: update the last-message preview, bump unread (unless it's the open
  // chat or our own message), and move the chat to the top of the list.
  useTauriEvent<{
    accountId: string;
    chatId: number;
    text: string | null;
    isOutgoing: boolean;
    hasMedia: boolean;
    mediaType?: string;
    date?: number;
    senderName?: string;
  }>('telegram:new-message', (evt) => {
    if (evt.accountId !== activeAccountId()) return;

    // The list item turns a bare attachment into a translated label (see previewOf).
    const text = evt.text?.trim() || '';
    const media = !text && evt.hasMedia ? (evt.mediaType || 'other') : undefined;
    const bumpUnread = !evt.isOutgoing && evt.chatId !== selectedChatId();

    const apply = (list: Chat[]): Chat[] => {
      const idx = list.findIndex((c) => c.id === evt.chatId);
      if (idx === -1) return list; // unknown chat — it will appear after next sync
      const updated: Chat = {
        ...list[idx],
        lastMessage: text || (media ? undefined : list[idx].lastMessage),
        lastMessageMedia: text ? undefined : (media ?? list[idx].lastMessageMedia),
        lastMessageDate: evt.date || Math.floor(Date.now() / 1000),
        lastMessageOutgoing: evt.isOutgoing,
        // In a private chat the title already names the author.
        lastMessageSender: !evt.isOutgoing && evt.senderName && list[idx].chatType !== 'user' ? evt.senderName : undefined,
        unreadCount: bumpUnread ? list[idx].unreadCount + 1 : list[idx].unreadCount,
      };
      const next = list.slice();
      next.splice(idx, 1);
      next.unshift(updated);
      return next;
    };

    setChats((prev) => apply(prev));
    // Mirror the reorder/update into the streaming array so a later frame flush
    // (during initial load) doesn't revert it.
    const merged = apply(loadedChatsArr);
    loadedChatsArr.length = 0;
    for (const c of merged) loadedChatsArr.push(c);
  });

  // Listen for connection-status events from backend updates handler
  useTauriEvent<{ accountId: string; status: string }>('connection-status', (evt) => {
    if (evt.accountId === activeAccountId()) {
      useConnectionStore.getState().setStatus(evt.status as 'connecting' | 'connected' | 'reconnecting' | 'disconnected');
    }
  });

  const cancelFrames = () => {
    if (flushFrame) cancelAnimationFrame(flushFrame);
    if (avatarFrame) cancelAnimationFrame(avatarFrame);
    flushFrame = 0;
    avatarFrame = 0;
  };
  onCleanup(cancelFrames);

  // Folders and tabs are per account: load the active account's set at start and on every switch
  createEffect(
    () => ({ accountId: accountsState.activeAccountId, loadedFor: folderState.accountId }),
    ({ accountId, loadedFor }) => {
      if (accountId && loadedFor !== accountId) useFolderStore.getState().loadFromDb(accountId);
    },
  );

  // A folder tab of the previous account does not exist in this one
  createEffect(
    () => {
      if (!folderState.loaded) return false;
      const filter = activeFilter();
      const builtin = (BUILTIN_TAB_IDS as readonly string[]).includes(filter);
      return !builtin && !folderState.folders.some((f) => f.id === filter);
    },
    (missing) => { if (missing) setActiveFilter('all'); },
  );

  // On start and on every account switch: clear the streaming state, show the account's cached
  // list at once (or a skeleton), then load the server's list and start the background sync.
  createEffect(activeAccountId, (accountId) => {
    cancelFrames();
    pendingAvatars.clear();
    chatIdsSet.clear();
    loadedChatsArr.length = 0;
    // Switching accounts: hide the old account's chats and open chat at once. The new account's cached
    // list (if any) shows right away, otherwise a skeleton stands in until the first chats arrive.
    const cached = accountId ? (syncedChats(accountId) ?? useChatsStore.getState().getChats(accountId)) : undefined;
    setChats(cached ?? []);
    setLoading(!!accountId && (!cached || cached.length === 0));
    setError('');
    // A route to this account opens its chat and topic; any other switch starts with no chat open.
    const target = routeTarget?.accountId === accountId ? routeTarget : null;
    routeTarget = null;
    setSelectedChatId(target?.chatId ?? null);
    openTopic(null);
    setPendingTopicId(target?.topicId ?? null);

    if (!accountId || !activeAccount()) {
      setError(t('no_active_account'));
      return;
    }

    let stale = false;
    // The server's list and the fresh load start together; the list only fills the screen while no
    // streamed chat has arrived yet (waiting for it first delayed the load by a full listing).
    invoke<Chat[]>('get_cached_chats', { accountId })
      .then((serverCached) => {
        if (stale || chatIdsSet.size > 0 || feedHas(accountId) || !serverCached || serverCached.length === 0) return;
        setChats(serverCached);
        setLoading(false);
      })
      .catch(() => {});
    const loadAndSync = async () => {
      try {
        await invoke('start_loading_chats', { accountId });
        if (stale) return;
        // start_loading_chats returned successfully → connection is alive
        useConnectionStore.getState().setConnected();
      } catch (err) {
        if (stale) return;
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg || 'Failed to load chats');
        setLoading(false);
      }
    };

    void loadAndSync();
    return () => { stale = true; };
  });

  // The server's change feed (remote mode): every change to the account's chats lands here at once.
  createEffect(
    () => {
      const accountId = activeAccountId();
      return accountId ? syncedChats(accountId) : undefined;
    },
    (feed) => {
      if (!feed) return;
      setChats((prev) => mergeChats(feed, prev, selectedChatId()));
      setLoading(false);
      setError('');
    },
  );

  // Unread counts per folder tab
  const unreadCounts = createMemo(() => {
    const counts: Record<string, number> = {};
    const unreadChats = chats().filter((c) => c.unreadCount > 0);
    const favs = favorites();
    const folders = folderState.folders;
    for (const id of ['all', 'contacts', 'chats', 'favorites']) {
      counts[id] = unreadChats.filter((c) => tabHasChat(id, c, favs, folders, false)).length;
    }
    for (const folder of folders) {
      counts[folder.id] = unreadChats.filter((c) => folderHasChat(folder, c)).length;
    }
    return counts;
  });

  const organizer = useChatOrganizerStore();

  /** Comments of a public account are one list: chat tabs (people, groups, unread) mean nothing there. */
  const publicComments = () => isPublicKind(activeAccount()?.kind);
  const listFilter = () => (publicComments() ? 'all' : activeFilter());

  // Filtered chats with debounced search
  const filteredChats = createMemo(() => {
    const query = debouncedSearch().trim().toLowerCase();
    const filter = listFilter();
    const favs = favorites();
    const folders = folderState.folders;
    const filtered = chats().filter((chat) => {
      if (query && !chat.title.toLowerCase().includes(query) && !chat.username?.toLowerCase().includes(query)) {
        return false;
      }
      return tabHasChat(filter, chat, favs, folders, true);
    });

    // Archived chats leave the list unless the archive is open or a search is running
    const searching = query !== '';
    const showArchived = organizer.showArchived;
    const archived = organizer.archived;
    const visible = filtered.filter((chat) => searching || (showArchived ? archived.has(chat.id) : !archived.has(chat.id)));

    // All folders except "all": unread chats first, preserving relative order within each group
    let ordered = visible;
    if (filter !== 'all') {
      const unread = visible.filter((c) => c.unreadCount > 0);
      const read = visible.filter((c) => c.unreadCount === 0);
      ordered = [...unread, ...read];
    }

    // Pinned chats first, in the order they were pinned
    const pinned = organizer.pinned;
    if (pinned.length > 0 && !showArchived) {
      const rank = (id: number) => { const i = pinned.indexOf(id); return i === -1 ? Infinity : i; };
      const top = ordered.filter((c) => pinned.includes(c.id)).sort((a, b) => rank(a.id) - rank(b.id));
      return [...top, ...ordered.filter((c) => !pinned.includes(c.id))];
    }
    return ordered;
  });

  // Reset highlighted index and global search limit when the search or the tab changes
  createEffect(
    () => [debouncedSearch(), activeFilter()] as const,
    () => {
      setHighlightedIndex(-1);
      setGlobalSearchLimit(5);
    },
  );

  // Global search (contacts.Search)
  createEffect(
    () => ({ query: remoteSearch() ? debouncedSearch().trim() : '', accountId: activeAccount()?.id, limit: globalSearchLimit() }),
    ({ query, accountId, limit }) => {
      if (!query || !accountId) {
        setGlobalResults([]);
        setGlobalLoading(false);
        return;
      }

      let cancelled = false;
      setGlobalLoading(true);

      invoke<GlobalSearchResult[]>('global_search', { accountId, query, limit })
        .then((results) => {
          if (!cancelled) {
            setGlobalResults(results);
            setGlobalLoading(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            console.error('Global search failed:', err);
            setGlobalResults([]);
            setGlobalLoading(false);
          }
        });

      return () => { cancelled = true; };
    },
  );

  // Cross-chat message search (messages.SearchGlobal)
  createEffect(
    () => ({ query: remoteSearch() ? debouncedSearch().trim() : '', accountId: activeAccount()?.id }),
    ({ query, accountId }) => {
      if (!query || !accountId) {
        setMessageResults([]);
        setMessagesLoading(false);
        return;
      }

      let cancelled = false;
      setMessagesLoading(true);

      invoke<GlobalMessageResult[]>('search_all_messages', { accountId, query, limit: 10 })
        .then((results) => {
          if (!cancelled) {
            setMessageResults(results);
            setMessagesLoading(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            console.error('Message search failed:', err);
            setMessageResults([]);
            setMessagesLoading(false);
          }
        });

      return () => { cancelled = true; };
    },
  );

  const closeSearch = () => {
    setSearchQuery('');
    setIsSearchExpanded(false);
  };

  // Open a chat from search; one missing from the dialog list opens from the hit itself.
  const openSearchChat = (chat: Chat) => {
    const account = activeAccount();
    if (account && !chats().some((c) => c.id === chat.id)) setFoundChat({ accountId: account.id, chat });
    handleChatClick(chat.id);
  };

  const handleGlobalResultClick = (result: GlobalSearchResult) => {
    openSearchChat(chatFromGlobalResult(result));
    closeSearch();
  };

  // One timer for the jump highlight: an older jump's timer must not clear a newer highlight.
  let highlightTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(highlightTimer));
  const handleScrollToMessage = (messageId: number) => {
    clearTimeout(highlightTimer);
    setHighlightedMessageId(messageId);
    messageList?.scrollToMessage(messageId);
    // Clear highlight after animation
    highlightTimer = setTimeout(() => setHighlightedMessageId(null), 2000);
  };

  const handleMessageResultClick = (result: GlobalMessageResult) => {
    openSearchChat(chatFromMessageResult(result));
    closeSearch();
    // Scroll to message after a short delay to let the chat load
    setTimeout(() => handleScrollToMessage(result.messageId), 500);
  };

  const handleShowMoreGlobal = () => setGlobalSearchLimit((prev) => prev + 20);

  // Mark chat as read locally (optimistic update for unread badge)
  const clearUnreadCount = (chatId: number) => {
    const account = activeAccount();
    if (!account) return;
    const chat = chats().find((c) => c.id === chatId);
    if (!chat || chat.unreadCount === 0) return;

    // Update local state immediately (optimistic)
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c)));
    // Also update the streaming buffer for consistency
    const idx = loadedChatsArr.findIndex((c) => c.id === chatId);
    if (idx !== -1) {
      loadedChatsArr[idx] = { ...loadedChatsArr[idx], unreadCount: 0 };
    }
    // Update persisted chats store
    useChatsStore.getState().updateUnreadCount(account.id, chatId, 0);
  };

  // Mark messages as read via context menu (without opening the chat)
  const markChatAsRead = async (chatId: number) => {
    const account = activeAccount();
    if (!account) return;
    clearUnreadCount(chatId);

    // Use max_id=2147483647 (i32::MAX) to mark all messages as read
    try {
      await invoke('mark_messages_read', { accountId: account.id, chatId, maxId: 2147483647 });
    } catch (err) {
      console.error('[MainLayout] Failed to mark messages as read:', err);
    }
  };

  const chatsInTab = (folderId: string) =>
    chats().filter((chat) => tabHasChat(folderId, chat, favorites(), folderState.folders, false));

  // Read All chats in a folder/filter
  const handleReadAllFolder = (folderId: string) => {
    chatsInTab(folderId).filter((c) => c.unreadCount > 0).forEach((chat) => { void markChatAsRead(chat.id); });
  };

  // Mute All chats in a folder/filter
  const handleMuteAllFolder = (folderId: string) => {
    const { toggleMute, isMuted } = useMuteStore.getState();
    chatsInTab(folderId).forEach((chat) => {
      if (!isMuted(chat.id)) toggleMute(chat.id);
    });
  };

  const handleChatClick = (chatId: number) => {
    setSelectedChatId(chatId);
    openTopic(null); // Reset topic when switching chats
    prioritizeChat(chatId);
    // Clear unread badge immediately; the actual read acknowledgement
    // will be sent by MessageList after messages load with the correct max_id
    clearUnreadCount(chatId);
  };

  // System notification clicked: switch to its account and open the chat.
  useTauriEvent<{ accountId: string; chatId: number }>('notification-clicked', (evt) => {
    const accounts = useAccountsStore.getState();
    if (accounts.activeAccountId !== evt.accountId) {
      // The account switch closes the open chat: carry the notification's chat over it.
      routeTarget = { accountId: evt.accountId, chatId: evt.chatId };
      accounts.setActiveAccount(evt.accountId);
    }
    setShowSettings(false);
    handleChatClick(evt.chatId);
  });

  const toggleFavorite = (chatId: number) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      localStorage.setItem('favorites', JSON.stringify([...next]));
      return next;
    });
    setContextMenu(null);
  };

  const handleContextMenu = (e: MouseEvent, chatId: number, chat?: Chat) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, chatId, chat });
  };

  const chatById = (id: number | null) => resolveChat(chats(), id, foundChat(), activeAccount()?.id);

  const selectedChat = createMemo(() => chatById(selectedChatId()));

  // The address follows the open account, chat and topic, so reload, back/forward and a copied link
  // land in the same place. Writes are coalesced to one per turn: an account switch passes through
  // "new account, old chat" before the chat closes, and that path must not reach the history.
  const routeNow = () => {
    const page = activePageId();
    if (page) return routePath({ pageId: page });
    const chat = selectedChat();
    const pending = chat && !chat.isForum ? null : pendingTopicId();
    return routePath({
      accountId: activeAccountId() ?? undefined,
      chatId: selectedChatId() ?? undefined,
      topicId: selectedTopic()?.id ?? pending ?? undefined,
    });
  };
  if (routed) {
    let routeTimer: ReturnType<typeof setTimeout> | undefined;
    let replaceNext = true; // the first write fixes up the entry the page was opened with
    createEffect(routeNow, () => {
      clearTimeout(routeTimer);
      routeTimer = setTimeout(() => {
        const path = routeNow();
        const replace = replaceNext;
        replaceNext = false;
        if (path === location.pathname) return;
        if (replace) history.replaceState(null, '', path);
        else history.pushState(null, '', path);
      }, 0);
    });
    // Back and forward open the account, chat and topic the address names.
    const onPopState = () => {
      const route = parseRoute(location.pathname);
      if (route.pageId) {
        setActivePageId(route.pageId);
        return;
      }
      setActivePageId(null);
      const accounts = useAccountsStore.getState();
      if (!route.accountId || !accounts.accounts.some((a) => a.id === route.accountId)) {
        history.replaceState(null, '', routeNow());
        return;
      }
      const chatChanged = route.chatId !== (selectedChatId() ?? undefined);
      if (route.accountId !== accounts.activeAccountId) {
        routeTarget = route;
        accounts.setActiveAccount(route.accountId);
      }
      setSelectedChatId(route.chatId ?? null);
      if (route.chatId !== undefined && chatChanged) prioritizeChat(route.chatId);
      if (chatChanged || route.topicId === undefined || selectedTopic()?.id !== route.topicId) {
        openTopic(null);
        setPendingTopicId(route.topicId ?? null);
      }
    };
    window.addEventListener('popstate', onPopState);
    onCleanup(() => {
      clearTimeout(routeTimer);
      window.removeEventListener('popstate', onPopState);
    });
  }

  // The agent dock (web, signed in to a server): Claude Code or Codex beside the chat. The agent sees the
  // open account, chat and topic, and its "open" commands go through the address like back/forward.
  const agentOn = routed && agentToken() !== null;
  const DOCK_OPEN_KEY = 'vasya-agent-dock-open';
  const [dockOpen, setDockOpen] = createSignal(agentOn && localStorage.getItem(DOCK_OPEN_KEY) === '1');
  const [dockMounted, setDockMounted] = createSignal(dockOpen());
  const clip = (s: string | null | undefined, max: number) => (s ? s.slice(0, max) : null);
  const accountName = (a: { userInfo: { first_name: string; last_name?: string } } | null) =>
    a ? [a.userInfo.first_name, a.userInfo.last_name].filter(Boolean).join(' ') : '';
  const agentFocus = createMemo((): FocusSource => {
    const account = activeAccount();
    const pageId = activePageId();
    const chat = pageId ? null : selectedChat();
    const topic = chat?.isForum ? selectedTopic() : null;
    const provider = account ? account.kind ?? 'telegram' : null;
    return {
      accountId: account?.id ?? null,
      accountLabel: clip(accountName(account), 120),
      provider,
      chatId: chat?.id ?? null,
      providerChatId: account && chat && provider !== 'telegram' ? providerRawChatId(account.id, chat.id) : null,
      chatTitle: clip(chat?.title, 200),
      topicId: topic?.id ?? null,
      topicTitle: clip(topic?.title, 200),
      pageId,
      pageTitle: clip(pageById(pageId)?.title, 200),
    };
  });
  const agentLink: AgentLink | null = agentOn
    ? createAgentLink({
        focus: agentFocus,
        apply: (cmd) => {
          if (cmd.op === 'page') {
            setActivePageId(cmd.id);
            return true;
          }
          const state = useAccountsStore.getState();
          return showCommand(cmd, state.accounts, state.activeAccountId);
        },
        onPages: setPages,
      })
    : null;
  // The agent's pages for the rail: read once at start; a page list that is not empty keeps the stream open,
  // so the agent's edits show at once even before the dock is first opened.
  if (agentOn) {
    void agentApi
      .pages()
      .then(({ pages }) => {
        setPages(pages);
        if (pages.length > 0) agentLink?.follow();
      })
      .catch(() => {});
  }
  const openFromPage = (cmd: Parameters<typeof showCommand>[0]) => {
    const state = useAccountsStore.getState();
    if (!showCommand(cmd, state.accounts, state.activeAccountId)) return;
    setActivePageId(null);
  };
  const dockSees = createMemo((): DockSees | null => {
    const page = activePageId();
    if (page) return { chat: pageById(page)?.title ?? page, account: null };
    const chat = selectedChat();
    if (!chat) return null;
    const topic = chat.isForum ? selectedTopic() : null;
    return { chat: topic ? `${chat.title} › ${topic.title}` : chat.title, account: accountName(activeAccount()) || null };
  });
  const setDock = (open: boolean) => {
    setDockOpen(open);
    if (open) {
      setDockMounted(true);
      agentLink?.markUsed();
    }
    try {
      localStorage.setItem(DOCK_OPEN_KEY, open ? '1' : '0');
    } catch {
      // private mode: not remembered
    }
  };
  if (agentOn) {
    // Ctrl+` works everywhere, the terminal included (its key handler lets the chord through).
    const onDockKey = (e: KeyboardEvent) => {
      if (!isToggleChord(e) || e.repeat) return;
      e.preventDefault();
      setDock(!dockOpen());
    };
    window.addEventListener('keydown', onDockKey);
    onCleanup(() => window.removeEventListener('keydown', onDockKey));
  }

  // The message pane is recreated per chat and topic, like the React `key`.
  const messagePaneKey = createMemo(() => {
    const chat = selectedChat();
    if (!chat) return null;
    const topic = selectedTopic();
    return topic ? `${chat.id}-${topic.id}` : String(chat.id);
  });

  const focusSearch = (delay: number) => {
    setIsSearchExpanded(true);
    setTimeout(() => searchInput?.focus(), delay);
  };

  const scrollHighlightedIntoView = () => {
    setTimeout(() => {
      chatListEl?.querySelector('.chat-item.keyboard-highlighted')?.scrollIntoView({ block: 'nearest' });
    }, 0);
  };

  // Global hotkeys: one window listener that reads the current state at key time.
  const handleGlobalKeydown = (e: KeyboardEvent) => {
    const hotkeys = useHotkeysStore.getState().hotkeys;
    // Helper: Check if hotkey matches
    const isMatch = (id: string): boolean => {
      const config = hotkeys.find((h) => h.id === id);
      if (!config) return false;

      const keys = config.keys;
      const configModifiers = keys.filter((k) => ['Meta', 'Ctrl', 'Alt', 'Shift'].includes(k));
      const configNonModifiers = keys.filter((k) => !['Meta', 'Ctrl', 'Alt', 'Shift'].includes(k));

      if (configModifiers.includes('Meta') !== e.metaKey) return false;
      if (configModifiers.includes('Ctrl') !== e.ctrlKey) return false;
      if (configModifiers.includes('Alt') !== e.altKey) return false;
      if (configModifiers.includes('Shift') !== e.shiftKey) return false;

      if (configNonModifiers.length === 0) return false;
      const targetKey = configNonModifiers[0];
      if (targetKey.toLowerCase() !== e.key.toLowerCase()) return false;

      return true;
    };

    const list = filteredChats();
    const currentId = selectedChatId();
    const noModifiers = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;

    // --- Search result keyboard navigation (Arrow keys + Enter in search input) ---
    const isSearchInputFocused = !!searchInput && document.activeElement === searchInput;
    const isSearchActive = isSearchExpanded() && searchQuery().trim().length > 0;

    if (isSearchInputFocused && isSearchActive && list.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const prev = highlightedIndex();
        setHighlightedIndex(prev < list.length - 1 ? prev + 1 : 0);
        scrollHighlightedIntoView();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = highlightedIndex();
        setHighlightedIndex(prev > 0 ? prev - 1 : list.length - 1);
        scrollHighlightedIntoView();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const idx = highlightedIndex() >= 0 ? highlightedIndex() : 0;
        if (list[idx]) {
          handleChatClick(list[idx].id);
          closeSearch();
          setHighlightedIndex(-1);
          searchInput?.blur();
        }
        return;
      }
    }

    // --- Escape: context-sensitive close ---
    if (e.key === 'Escape' && noModifiers) {
      // A layer above (viewer, dialog, menu, in-chat search, edit) already closed itself.
      if (e.defaultPrevented) return;
      if (showSettings()) {
        e.preventDefault();
        setShowSettings(false);
        return;
      }
      if (isSearchExpanded()) {
        e.preventDefault();
        closeSearch();
        setHighlightedIndex(-1);
        // The collapsed input would keep focus and swallow the next hotkeys.
        searchInput?.blur();
        return;
      }
      if (showChatInfo()) {
        e.preventDefault();
        setShowChatInfo(false);
        return;
      }
      if (selectedTopic()) {
        e.preventDefault();
        openTopic(null);
        return;
      }
      if (useSelectionStore.getState().isSelectionMode) {
        e.preventDefault();
        useSelectionStore.getState().exitSelectionMode();
        return;
      }
      if (currentId) {
        e.preventDefault();
        setSelectedChatId(null);
        return;
      }
      return;
    }

    // --- Don't process other hotkeys when typing in an input/textarea ---
    const tag = (e.target as HTMLElement)?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable;

    // Focus search (Cmd+K / Ctrl+K)
    if (isMatch('focus_search')) {
      e.preventDefault();
      focusSearch(50);
      return;
    }

    // Search in chat (Cmd+F / Ctrl+F)
    if (isMatch('search_in_chat')) {
      e.preventDefault();
      if (currentId) {
        chatHeader?.toggleSearch();
      } else {
        // No chat open: focus sidebar search instead
        focusSearch(50);
      }
      return;
    }

    // Open settings
    if (isMatch('open_settings')) {
      e.preventDefault();
      setShowSettings((prev) => !prev);
      return;
    }

    // Close panel (Ctrl+W)
    if (isMatch('close_panel')) {
      e.preventDefault();
      if (showSettings()) { setShowSettings(false); return; }
      if (showChatInfo()) { setShowChatInfo(false); return; }
      if (selectedTopic()) { openTopic(null); return; }
      if (currentId) { setSelectedChatId(null); return; }
      return;
    }

    // Skip navigation/action hotkeys when typing
    if (isTyping) return;

    const currentIdx = () => (currentId ? list.findIndex((c) => c.id === currentId) : -1);

    // Arrow Down/Up without modifiers: navigate chat list
    if (e.key === 'ArrowDown' && noModifiers) {
      e.preventDefault();
      if (list.length > 0) {
        const idx = currentIdx();
        handleChatClick(list[idx < list.length - 1 ? idx + 1 : 0].id);
      }
      return;
    }
    if (e.key === 'ArrowUp' && noModifiers) {
      e.preventDefault();
      if (list.length > 0) {
        const idx = currentIdx();
        handleChatClick(list[idx <= 0 ? list.length - 1 : idx - 1].id);
      }
      return;
    }

    // Next chat (Alt+Down)
    if (isMatch('next_chat') || isMatch('next_chat_tab')) {
      e.preventDefault();
      if (list.length > 0) {
        handleChatClick(list[(currentIdx() + 1) % list.length].id);
      }
      return;
    }

    // Prev chat (Alt+Up)
    if (isMatch('prev_chat') || isMatch('prev_chat_tab')) {
      e.preventDefault();
      if (list.length > 0) {
        const idx = currentIdx();
        handleChatClick(list[idx <= 0 ? list.length - 1 : idx - 1].id);
      }
      return;
    }

    // Next unread chat (Alt+Shift+Down)
    if (isMatch('next_unread_chat')) {
      e.preventDefault();
      if (list.length > 0) {
        const startIdx = currentIdx();
        for (let i = 1; i <= list.length; i++) {
          const idx = (startIdx + i) % list.length;
          if (list[idx].unreadCount > 0) {
            handleChatClick(list[idx].id);
            break;
          }
        }
      }
      return;
    }

    // Prev unread chat (Alt+Shift+Up)
    if (isMatch('prev_unread_chat')) {
      e.preventDefault();
      if (list.length > 0) {
        const startIdx = currentId ? list.findIndex((c) => c.id === currentId) : list.length;
        for (let i = 1; i <= list.length; i++) {
          const idx = (startIdx - i + list.length) % list.length;
          if (list[idx].unreadCount > 0) {
            handleChatClick(list[idx].id);
            break;
          }
        }
      }
      return;
    }

    // Mute/unmute chat (Ctrl+Shift+M)
    if (isMatch('mute_chat')) {
      e.preventDefault();
      if (currentId) {
        useMuteStore.getState().toggleMute(currentId);
      }
      return;
    }

    // Folder/tab switching (Ctrl+1-9)
    for (let n = 1; n <= 9; n++) {
      if (isMatch(`folder_${n}`)) {
        e.preventDefault();
        const tab = useFolderStore.getState().getVisibleTabs()[n - 1];
        if (tab) {
          setActiveFilter(tab.id);
        }
        return;
      }
    }

    // Scroll to top (Ctrl+Home)
    if (isMatch('scroll_to_top')) {
      e.preventDefault();
      messageList?.scrollToMessage(0);
      return;
    }

    // Scroll to bottom (Ctrl+End)
    if (isMatch('scroll_to_bottom')) {
      e.preventDefault();
      // Scroll the messages area to the bottom
      const scrollable = document.querySelector('.messages-area .messages-container');
      if (scrollable) scrollable.scrollTop = scrollable.scrollHeight;
      return;
    }
  };
  window.addEventListener('keydown', handleGlobalKeydown);
  onCleanup(() => window.removeEventListener('keydown', handleGlobalKeydown));

  const removeChats = (accountId: string, gone: Set<number>) => {
    const next = chats().filter((c) => !gone.has(c.id));
    setChats(next);
    setCachedChats(accountId, next);
    setSelectedChatId((cur) => (cur != null && gone.has(cur) ? null : cur));
  };

  const filters = () => (
    <ChatFilters
      activeFilter={activeFilter()}
      onFilterChange={setActiveFilter}
      unreadCounts={unreadCounts()}
      onReadAll={handleReadAllFolder}
      onMuteAll={handleMuteAllFolder}
    />
  );

  return (
    <div class={`main-layout ${selectedChatId() ? 'chat-open' : ''}${activePageId() ? ' page-open' : ''} layout-${settings.folderLayout}${showChatInfo() && selectedChat() ? ' info-open' : ''}`} style={{ '--sidebar-width': `${sidebarWidth()}px`, '--chat-info-width': `${infoWidth()}px` }}>
      <nav class="app-rail">
        <AccountSwitcher />
        <Show when={settings.folderLayout === 'vertical'}>
          <div class="app-rail-divider" />
          <div class="app-rail-folders"><Show when={!publicComments()}>{filters()}</Show></div>
        </Show>
        <div class="app-rail-bottom">
          <InstallApp />
          <button class="icon-button rail-button" title={t('my_qr_code' as any)} onClick={() => setShowMyQr(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <path d="M14 14h3v3h-3z" />
              <path d="M21 14v.01M14 21v.01M21 21h-3.5" />
            </svg>
          </button>
          <button class="icon-button rail-button" title={t('settings')} onClick={() => setShowSettings(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>
      </nav>
      <aside class="sidebar">
        <div class="sidebar-header">
          <div class="sidebar-header-top">
            <div class={`sidebar-search${isSearchExpanded() || searchQuery() ? ' active' : ''}`}>
              <button
                type="button"
                class="search-toggle"
                tabindex={-1}
                title={t('search')}
                onClick={() => focusSearch(0)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="11" cy="11" r="7"></circle>
                  <line x1="20" y1="20" x2="16.65" y2="16.65"></line>
                </svg>
              </button>
              <input
                ref={(el) => { searchInput = el; }}
                type="text"
                class="inline-search-input bare-input"
                placeholder={t('search')}
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
                onFocus={() => setIsSearchExpanded(true)}
                onBlur={() => { if (!searchQuery()) setIsSearchExpanded(false); }}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
              />
              <Show when={searchQuery()}>
                <button
                  type="button"
                  class="sidebar-search-clear"
                  title={t('close_search')}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setSearchQuery(''); searchInput?.focus(); }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              </Show>
            </div>
            <div class="sidebar-actions">
              <NewChatButton accountId={activeAccountId()} onChatCreated={(chatId) => handleChatClick(chatId)} />
              <button
                class={`icon-button${chatSelection.active ? ' active' : ''}`}
                title={t('bulk_select')}
                onClick={() => (chatSelection.active ? useChatSelectionStore.getState().exit() : useChatSelectionStore.getState().enter())}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 11 12 14 22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </button>
            </div>
          </div>
          <Show
            when={publicComments()}
            fallback={<Show when={settings.folderLayout === 'horizontal'}>{filters()}</Show>}
          >
            <h2 class="public-comments-heading"><Icon name="globe" size={16} />{t('public_comments')}</h2>
          </Show>
          <Show when={(organizer.archived.size > 0 || organizer.showArchived) && !chatSelection.active}>
            <button type="button" class="chat-archive-toggle" onClick={() => useChatOrganizerStore.getState().setShowArchived(!organizer.showArchived)}>
              {organizer.showArchived ? t('chat_archive_back') : t('chat_archive_open') + ' (' + organizer.archived.size + ')'}
            </button>
          </Show>
          <Show when={chatSelection.active}>
            <BulkLeaveBar visibleChats={filteredChats()} onLeave={() => setBulkDialog(true)} />
          </Show>
          <div ref={(el) => { chatListEl = el; }} style={{ 'flex': '1', 'min-height': '0px', 'display': 'flex', 'flex-direction': 'column' }}>
            <ChatList
              chats={filteredChats()}
              accountId={activeAccount()?.id}
              loading={loading()}
              error={error()}
              selectedChatId={selectedChatId()}
              favorites={favorites()}
              searchQuery={searchQuery()}
              highlightedIndex={highlightedIndex()}
              onChatClick={handleChatClick}
              onContextMenu={handleContextMenu}
              remoteSearch={remoteSearch()}
              globalResults={globalResults()}
              globalLoading={globalLoading()}
              messageResults={messageResults()}
              messagesLoading={messagesLoading()}
              onGlobalResultClick={handleGlobalResultClick}
              onMessageResultClick={handleMessageResultClick}
              onShowMoreGlobal={handleShowMoreGlobal}
            />
          </div>
        </div>
        <SidebarResizer width={sidebarWidth()} onChange={changeSidebarWidth} />
      </aside>

      <Show when={activePageId()}>
        {(id) => <PageView id={id()} onOpenChat={openFromPage} onMissing={() => setActivePageId(null)} />}
      </Show>

      <main class="content">
        <div class="content-bg" />
        <ChatHeader
          handle={(h) => { chatHeader = h; }}
          chat={selectedChat()}
          accountId={activeAccount()?.id}
          onScrollToMessage={handleScrollToMessage}
          onShowInfo={() => setShowChatInfo((open) => !open)}
          onDeleteChat={() => setSelectedChatId(null)}
          onBack={() => setSelectedChatId(null)}
        />

        <div class="messages-area">
          <Show
            when={activeAccount() && selectedChat()}
            fallback={
              <div class="empty-chat">
                <div class="empty-chat-bubble">
                  {t('select_chat')}
                </div>
              </div>
            }
          >
            <Show
              when={selectedChat()?.isForum && !selectedTopic()}
              fallback={
                <Show when={messagePaneKey()} keyed>
                  {(_key) => (
                    <MessageList
                      handle={(h) => { messageList = h; }}
                      accountId={activeAccount()?.id ?? ''}
                      chatId={selectedChat()?.id ?? 0}
                      chatTitle={selectedTopic()?.title ?? selectedChat()?.title ?? ''}
                      chatType={selectedChat()?.chatType}
                      highlightedMessageId={highlightedMessageId()}
                      topicId={selectedTopic()?.id}
                      onBackToTopics={selectedChat()?.isForum ? () => openTopic(null) : undefined}
                    />
                  )}
                </Show>
              }
            >
              <TopicList
                accountId={activeAccount()?.id ?? ''}
                chatId={selectedChat()?.id ?? 0}
                onTopicClick={(topic) => openTopic(topic)}
                openTopicId={pendingTopicId() ?? undefined}
                onOpenTopic={(topic) => openTopic(topic)}
              />
            </Show>
          </Show>
        </div>
      </main>

      <Show when={showChatInfo() && selectedChat()}>
        {(chat) => (
          <aside class="chat-info-pane">
            <PaneResizer
              class="chat-info-resizer"
              edge="start"
              width={infoWidth()}
              defaultWidth={INFO_DEFAULT_WIDTH}
              min={INFO_MIN_WIDTH}
              clamp={clampInfoWidth}
              onChange={changeInfoWidth}
              label={t('chat_info_resize')}
              bodyClass="pane-resizing"
            />
            <ChatInfoPanel chat={chat()} accountId={activeAccountId()!} onClose={() => setShowChatInfo(false)} />
          </aside>
        )}
      </Show>

      <Show when={agentOn && !dockOpen()}>
        <button
          type="button"
          class="agent-dock-rail"
          title={t('agent_toggle')}
          aria-label={t('agent_toggle')}
          aria-expanded="false"
          onClick={() => setDock(true)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" y1="19" x2="20" y2="19" />
          </svg>
          <span class="agent-dock-rail-label">{t('agent_title')}</span>
        </button>
      </Show>

      <Show when={dockMounted()}>
        <AgentDock open={dockOpen()} sees={dockSees()} linked={agentLink?.online() ?? false} onClose={() => setDock(false)} />
      </Show>

      <Show when={showSettings()}><AccountSettings onClose={() => setShowSettings(false)} /></Show>
      <Show when={showMyQr()}><MyQrCode onClose={() => setShowMyQr(false)} /></Show>

      <Show when={contextMenu()} keyed>
        {(menu) => {
          const chat = () => chatById(menu.chatId) ?? menu.chat;
          return (
            <ChatContextMenu
              x={menu.x}
              y={menu.y}
              chatId={menu.chatId}
              chatType={chat()?.chatType}
              chatTitle={chat()?.title}
              unreadCount={chat()?.unreadCount}
              isFavorite={favorites().has(menu.chatId)}
              onToggleFavorite={toggleFavorite}
              isPinned={organizer.pinned.includes(menu.chatId)}
              isArchived={organizer.archived.has(menu.chatId)}
              onViewProfile={(id) => {
                const found = chat();
                if (found) openSearchChat(found);
                else handleChatClick(id);
                setShowChatInfo(true);
              }}
              onTogglePin={(id) => useChatOrganizerStore.getState().togglePin(id)}
              onToggleArchive={(id) => useChatOrganizerStore.getState().toggleArchive(id)}
              onMarkAsRead={(id) => { void markChatAsRead(id); }}
              onDelete={(id) => { setLeaveError(''); setLeaveTarget({ id, title: chat()?.title ?? '' }); }}
              onSelect={(id) => useChatSelectionStore.getState().enter(id)}
              onClose={() => setContextMenu(null)}
            />
          );
        }}
      </Show>
      <Show when={bulkDialog() && activeAccount()}>
        {(account) => (
          <BulkLeaveDialog
            accountId={account().id}
            chats={chats().filter((c) => chatSelection.ids.has(c.id))}
            onLeft={(ids) => {
              removeChats(account().id, new Set(ids));
              useChatSelectionStore.getState().remove(ids);
            }}
            onClose={() => {
              setBulkDialog(false);
              if (useChatSelectionStore.getState().ids.size === 0) useChatSelectionStore.getState().exit();
            }}
          />
        )}
      </Show>

      <Show when={leaveTarget()} keyed>
        {(target) => (
          <div class="confirm-dialog-overlay" onClick={() => setLeaveTarget(null)}>
            <div class="confirm-dialog" onClick={(e) => e.stopPropagation()}>
              <h3>{t('delete_and_leave')}</h3>
              <p>{target.title ? `${target.title}: ` : ''}{t('delete_confirm')}</p>
              <Show when={leaveError()}><p style={{ 'color': '#e74c3c' }}>{leaveError()}</p></Show>
              <div class="confirm-dialog-actions">
                <button class="confirm-dialog-btn cancel" onClick={() => setLeaveTarget(null)}>
                  {t('cancel')}
                </button>
                <button class="confirm-dialog-btn danger" onClick={async () => {
                  const account = activeAccount();
                  if (!account) return;
                  try {
                    await invoke('delete_and_leave_chat', { accountId: account.id, chatId: target.id });
                    removeChats(account.id, new Set([target.id]));
                    setLeaveTarget(null);
                  } catch (err) {
                    setLeaveError(String(err));
                  }
                }}>
                  {t('delete_and_leave')}
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
};
