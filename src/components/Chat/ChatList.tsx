import { createEffect, createMemo, For, Match, Show, Switch } from 'solid-js';
import { Chat, GlobalSearchResult, GlobalMessageResult } from '../../types/telegram';
import { ChatListItem } from './ChatListItem';
import { currentLanguage, t } from '../../i18n';
import { useSettingsStore } from '../../store/settingsStore';
import { useChatSelectionStore, isBulkLeavable } from '../../store/chatSelectionStore';
import { ChatListSkeleton, RowsSkeleton } from '../common/Skeleton';
import { createVirtualList } from '../../ui/virtual';
import { chatFromGlobalResult, chatFromMessageResult } from '../../data/searchChat';
import './ChatList.css';

interface ChatListProps {
  chats: Chat[];
  /** The account the chats belong to (extension chat labels). */
  accountId?: string;
  loading: boolean;
  error: string;
  selectedChatId: number | null;
  favorites: Set<number>;
  searchQuery: string;
  highlightedIndex: number;
  onChatClick: (chatId: number) => void;
  /** `chat`: the row's own copy, for search hits that are not in `chats`. */
  onContextMenu: (e: MouseEvent, chatId: number, chat?: Chat) => void;
  /** Show the people and message search sections (the account's server can search beyond the list). */
  remoteSearch?: boolean;
  // New search props
  globalResults?: GlobalSearchResult[];
  globalLoading?: boolean;
  messageResults?: GlobalMessageResult[];
  messagesLoading?: boolean;
  onGlobalResultClick?: (result: GlobalSearchResult) => void;
  onMessageResultClick?: (result: GlobalMessageResult) => void;
  onShowMoreGlobal?: () => void;
}


function formatDate(timestamp: number, locale: string, yesterdayLabel: string): string {
  const date = new Date(timestamp * 1000);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return yesterdayLabel;
  }
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

function formatSubscribers(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1)}K`;
  }
  return count.toString();
}

/** Props shared by every chat row, read lazily so each row tracks only what it shows. */
function useRowProps(props: ChatListProps) {
  // Bulk-select mode (checkboxes, shift-range).
  const selection = useChatSelectionStore();
  const onSelectToggle = (id: number, shift: boolean) => {
    const st = useChatSelectionStore.getState();
    if (shift) st.rangeTo(props.chats.filter((c) => isBulkLeavable(c.chatType)).map((c) => c.id), id);
    else st.toggle(id);
  };
  return (chat: () => Chat, index: () => number) => (
    <ChatListItem
      chat={chat()}
      accountId={props.accountId}
      isSelected={props.selectedChatId === chat().id}
      isFavorite={props.favorites.has(chat().id)}
      isHighlighted={props.highlightedIndex === index()}
      onChatClick={props.onChatClick}
      onContextMenu={props.onContextMenu}
      selectionMode={selection.active}
      checked={selection.ids.has(chat().id)}
      selectable={isBulkLeavable(chat().chatType)}
      onSelectToggle={onSelectToggle}
    />
  );
}

const SearchResults = (props: ChatListProps) => {
  const settings = useSettingsStore();
  const row = useRowProps(props);
  const hasLocalResults = () => props.chats.length > 0;
  const hasGlobalResults = () => (props.globalResults?.length ?? 0) > 0;
  const hasMessageResults = () => (props.messageResults?.length ?? 0) > 0;
  const hasAnyResults = () => hasLocalResults() || hasGlobalResults() || hasMessageResults();

  return (
    <div class={`chat-list density-${settings.chatDensity}`}>
      <Switch>
        <Match when={props.loading && !hasAnyResults()}>
          <ChatListSkeleton />
        </Match>
        <Match when={props.error}>
          <div class="empty-state">
            <p style={{ 'color': 'var(--error-color)' }}>{props.error}</p>
          </div>
        </Match>
        <Match when={true}>
          {/* Section 1: Contacts and Chats (local filter) */}
          <Show when={hasLocalResults()}>
            <div class="search-section">
              <div class="search-section-header">
                {t('contacts_and_chats')}
              </div>
              <For each={props.chats} keyed={(chat) => chat.id}>
                {(chat, index) => row(chat, index)}
              </For>
            </div>
          </Show>

          <Show when={props.remoteSearch !== false}>
          {/* Section 2: Global Search */}
          <div class="search-section">
            <div class="search-section-header">
              {t('global_search')}
            </div>
            <Switch>
              <Match when={props.globalLoading}>
                <RowsSkeleton rows={3} />
              </Match>
              <Match when={hasGlobalResults()}>
                <For each={props.globalResults}>
                  {(result) => (
                    <div
                      class="chat-item global-result-item"
                      onClick={() => props.onGlobalResultClick?.(result)}
                      onContextMenu={(e) => props.onContextMenu(e, result.id, chatFromGlobalResult(result))}
                    >
                      <div class="chat-avatar">
                        <span class="avatar-placeholder">
                          {result.title.substring(0, 1).toUpperCase()}
                        </span>
                      </div>
                      <div class="chat-info">
                        <div class="chat-info-top">
                          <div class="chat-title-row">
                            <div class="chat-title">{result.title}</div>
                          </div>
                          <div class="chat-meta-right">
                            <span class="global-result-type">
                              {result.resultType === 'channel' ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                                </svg>
                              ) : result.resultType === 'group' ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                                  <circle cx="9" cy="7" r="4" />
                                  <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
                                </svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                  <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                                  <circle cx="12" cy="7" r="4" />
                                </svg>
                              )}
                            </span>
                          </div>
                        </div>
                        <div class="chat-info-bottom">
                          <div class="chat-preview global-result-meta">
                            {result.username && (
                              <span class="global-result-username">@{result.username}</span>
                            )}
                            {result.subscribersCount != null && result.subscribersCount > 0 && (
                              <span class="global-result-subs">
                                {formatSubscribers(result.subscribersCount)} {t('subscribers')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </For>
                <Show when={props.onShowMoreGlobal}>
                  <button class="show-more-btn" onClick={() => props.onShowMoreGlobal?.()}>
                    {t('show_more')}
                  </button>
                </Show>
              </Match>
              <Match when={true}>
                <div class="search-section-empty">
                  {t('search_no_results')}
                </div>
              </Match>
            </Switch>
          </div>

          {/* Section 3: Messages */}
          <div class="search-section">
            <div class="search-section-header">
              <span>{t('messages_section')}</span>
              <span class="search-section-badge">{t('from_all_chats')}</span>
            </div>
            <Switch>
              <Match when={props.messagesLoading}>
                <RowsSkeleton rows={3} />
              </Match>
              <Match when={hasMessageResults()}>
                <For each={props.messageResults}>
                  {(msg) => (
                  <div
                    class="chat-item message-result-item"
                    onClick={() => props.onMessageResultClick?.(msg)}
                    onContextMenu={(e) => props.onContextMenu(e, msg.chatId, chatFromMessageResult(msg))}
                  >
                    <div class="chat-avatar">
                      <span class="avatar-placeholder">
                        {msg.chatTitle.substring(0, 1).toUpperCase()}
                      </span>
                    </div>
                    <div class="chat-info">
                      <div class="chat-info-top">
                        <div class="chat-title-row">
                          <div class="chat-title">{msg.chatTitle}</div>
                        </div>
                        <div class="chat-meta-right">
                          <div class="chat-time">{formatDate(msg.date, currentLanguage(), t('yesterday'))}</div>
                        </div>
                      </div>
                      <div class="chat-info-bottom">
                        <div class="chat-preview message-result-preview">
                          {msg.senderName && (
                            <span class="preview-sender">{msg.senderName}: </span>
                          )}
                          {msg.text || ''}
                        </div>
                      </div>
                    </div>
                  </div>
                  )}
                </For>
              </Match>
              <Match when={true}>
                <div class="search-section-empty">
                  {t('search_no_results')}
                </div>
              </Match>
            </Switch>
          </div>
          </Show>

          {/* Show overall empty state only if nothing found anywhere */}
          <Show when={!hasAnyResults() && !props.globalLoading && !props.messagesLoading}>
            <div class="empty-state">
              <p>{t('nothing_found')}</p>
            </div>
          </Show>
        </Match>
      </Switch>
    </div>
  );
};

const VirtualRows = (props: ChatListProps & { scrollElement: () => HTMLDivElement | undefined }) => {
  const settings = useSettingsStore();
  const row = useRowProps(props);

  // Virtualize the (potentially huge) normal chat list so only visible rows are
  // in the DOM. Heights are measured per-row (measureElement) since density and
  // wrapped titles vary; estimate is just for the initial scrollbar.
  const list = createVirtualList<HTMLDivElement, HTMLDivElement>(() => {
    const chats = props.chats;
    const density = settings.chatDensity;
    return {
      count: chats.length,
      getScrollElement: () => props.scrollElement() ?? null,
      estimateSize: () => (density === 'very-compact' ? 52 : density === 'compact' ? 60 : 72),
      overscan: 8,
      getItemKey: (index: number) => chats[index]?.id ?? index,
    };
  });

  // Keep the keyboard-highlighted row visible when navigating with arrow keys.
  createEffect(
    () => [props.highlightedIndex, props.chats.length] as const,
    ([index, count]) => {
      if (index >= 0 && index < count) list.scrollToIndex(index, { align: 'auto' });
    },
  );

  return (
    <div style={{ 'height': `${list.totalSize()}px`, 'width': '100%', 'position': 'relative' }}>
      <For each={list.items()} keyed={(vi) => vi.key}>
        {(vi) => {
          const chat = createMemo(() => props.chats[vi().index]);
          return (
            <Show when={chat()}>
              <div
                data-index={vi().index}
                ref={list.measureElement}
                style={{ 'position': 'absolute', 'top': '0px', 'left': '0px', 'width': '100%', 'transform': `translateY(${vi().start}px)` }}
              >
                {row(() => chat()!, () => vi().index)}
              </div>
            </Show>
          );
        }}
      </For>
    </div>
  );
};

export const ChatList = (props: ChatListProps) => {
  const settings = useSettingsStore();
  const isSearchActive = () => props.searchQuery.trim().length > 0;
  let scroller: HTMLDivElement | undefined;

  // When search is active, show sectioned results; otherwise the virtual list.
  return (
    <Show when={!isSearchActive()} fallback={<SearchResults {...props} />}>
      <div class={`chat-list density-${settings.chatDensity}`} ref={(el) => { scroller = el; }}>
        <Switch>
          <Match when={props.loading}>
            <ChatListSkeleton />
          </Match>
          <Match when={props.error}>
            <div class="empty-state">
              <p style={{ 'color': 'var(--error-color)' }}>{props.error}</p>
            </div>
          </Match>
          <Match when={props.chats.length > 0}>
            <VirtualRows {...props} scrollElement={() => scroller} />
          </Match>
          <Match when={true}>
            <div class="empty-state" style={{ 'margin-top': '20px' }}>
              <p>
                {t('chats_will_appear')}
                <br />
                {t('after_sync')}
              </p>
            </div>
          </Match>
        </Switch>
      </div>
    </Show>
  );
};
