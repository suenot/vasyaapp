import { createEffect, createMemo, createSignal, Match, Show, Switch } from 'solid-js';
import { invoke } from '../../transport';
import { Chat, Message } from '../../types/telegram';
import { cachedMessages } from '../../data/sync';
import { MESSAGES_PER_CHAT } from '../../data/cache';
import { useMessagesStore } from '../../store/messagesStore';
import { matchMessages, mergeSearchHits } from '../../utils/messageSearch';
import { useConnectionStore } from '../../store/connectionStore';
import { useMuteStore } from '../../store/muteStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useCallStore } from '../../store/callStore';
import { useDebounce } from '../../hooks/useDebounce';
import { t, type TranslationKey } from '../../i18n';
import { focusOnMount } from '../../ui/focus';
import { providerRawChatId } from '../../transport/providers';
import { automationNetworkOf } from '../../transport/providerRegistry';
import { contactPhone } from '../../utils/phoneFormat';
import { PhoneLine } from './PhoneLine';
import { ExtensionSlot } from '../../extensions/ExtensionSlot';
import { chatContext } from '../../extensions/context';
import { chatLabel } from '../../extensions/store';
import { sameLabel } from '../../extensions/titles';

/** A search result: enough to count it and to jump to it. */
type SearchHit = Pick<Message, 'id' | 'date'>;

export interface ChatHeaderHandle {
  toggleSearch: () => void;
}

interface ChatHeaderProps {
  chat: Chat | null;
  accountId?: string;
  onScrollToMessage?: (messageId: number) => void;
  onShowInfo?: () => void;
  onDeleteChat?: () => void;
  onBack?: () => void;
  /** Receives the imperative API once, on mount (replaces the React forwardRef). */
  handle?: (handle: ChatHeaderHandle) => void;
}

const STATUS_KEYS: Record<string, TranslationKey> = {
  connected: 'status_online',
  connecting: 'status_connecting',
  reconnecting: 'status_reconnecting',
  disconnected: 'status_offline',
};

export const ChatHeader = (props: ChatHeaderProps) => {
  const connection = useConnectionStore();
  const mute = useMuteStore();
  const settings = useSettingsStore();
  const [showSearch, setShowSearch] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal('');
  const [searchResults, setSearchResults] = createSignal<SearchHit[]>([]);
  const [currentResultIndex, setCurrentResultIndex] = createSignal(0);
  const [searching, setSearching] = createSignal(false);
  const [showMenu, setShowMenu] = createSignal(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = createSignal(false);
  let menu: HTMLDivElement | undefined;
  const debouncedQuery = useDebounce(searchQuery, 400);

  // Search when the debounced query (or the chat) changes
  createEffect(
    () => ({ query: debouncedQuery().trim(), chatId: props.chat?.id, accountId: props.accountId }),
    ({ query, chatId, accountId }) => {
      if (!query || chatId === undefined || !accountId) {
        setSearchResults([]);
        setCurrentResultIndex(0);
        return;
      }
      let cancelled = false;
      setSearching(true);
      // Two sources, shown as each answers: the messages on this device (at
      // once, and the only answer for WhatsApp, email and an offline Telegram
      // account) and the server search over the whole history.
      let hits: SearchHit[] = [];
      let local: SearchHit[] = [];
      let server: SearchHit[] = [];
      const show = (next: SearchHit[]) => {
        if (cancelled) return;
        // Keep the hit on screen when the second answer arrives; jump to the newest otherwise.
        const current = hits[currentResultIndex()]?.id;
        const keep = current === undefined ? -1 : next.findIndex((h) => h.id === current);
        hits = next;
        setSearchResults(next);
        if (keep >= 0) {
          setCurrentResultIndex(keep);
          return;
        }
        setCurrentResultIndex(0);
        if (next.length > 0) props.onScrollToMessage?.(next[0].id);
      };
      const shown = useMessagesStore.getState().messagesByChat[chatId] ?? [];
      const fromDevice = cachedMessages(accountId, chatId, MESSAGES_PER_CHAT).then((stored) => {
        local = matchMessages([...shown, ...stored], query);
        show(mergeSearchHits(server, local));
      });
      const fromServer = invoke<Message[]>('search_messages', { accountId, chatId, query, limit: 100 })
        .then((found) => {
          server = found;
          show(mergeSearchHits(server, local));
        })
        .catch(() => undefined);
      void Promise.all([fromDevice, fromServer]).finally(() => {
        if (!cancelled) setSearching(false);
      });
      return () => { cancelled = true; };
    },
  );

  // Close menu on outside click
  createEffect(showMenu, (open) => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (menu && !menu.contains(e.target as Node)) setShowMenu(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  });

  const toggleSearch = () => {
    if (showSearch()) {
      setSearchQuery('');
      setSearchResults([]);
    }
    setShowSearch(!showSearch());
    setShowMenu(false);
  };

  props.handle?.({ toggleSearch });

  const navigateResult = (direction: 'prev' | 'next') => {
    const results = searchResults();
    if (results.length === 0) return;
    const prev = currentResultIndex();
    const next = direction === 'next'
      ? (prev + 1) % results.length
      : (prev - 1 + results.length) % results.length;
    setCurrentResultIndex(next);
    props.onScrollToMessage?.(results[next].id);
  };

  const handleSearchKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      navigateResult(e.shiftKey ? 'prev' : 'next');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      toggleSearch();
    }
  };

  // The status is this app's own connection. Under a person's name "online" would claim that they are
  // there, which these networks do not tell us, so a working connection shows the network instead.
  const statusText = () => {
    const network = connection.status === 'connected' ? automationNetworkOf(props.accountId) : undefined;
    return network ?? (STATUS_KEYS[connection.status] ? t(STATUS_KEYS[connection.status]) : connection.status);
  };
  const isMuted = () => !!props.chat && mute.mutedChats.has(props.chat.id);
  const phoneOf = (chat: Chat) => (props.accountId ? contactPhone(providerRawChatId(props.accountId, chat.id), chat.title, chat.chatType, chat.phone) : null);
  // An extension may name the contact; the chat's own title stays in the tooltip and everywhere else.
  const label = createMemo(() => (props.chat ? chatLabel(props.accountId, props.chat) : null), { equals: sameLabel });
  const shownPhone = (chat: Chat) => phoneOf(chat) ?? label()?.phone ?? null;

  return (
    <Show when={props.chat} fallback={<div style={{ 'height': '56px' }} />}>
      {(chat) => (
        <>
          <header class="content-header">
            <Show
              when={showSearch()}
              fallback={
                <>
                  <div class="header-left" style={{ 'display': 'flex', 'align-items': 'center', 'gap': '8px' }}>
                    <button class="back-button" onClick={() => props.onBack?.()}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="19" y1="12" x2="5" y2="12"></line>
                        <polyline points="12 19 5 12 12 5"></polyline>
                      </svg>
                    </button>
                    <div
                      class={`content-header-info${props.onShowInfo ? ' clickable' : ''}`}
                      title={props.onShowInfo ? t('chat_info') : undefined}
                      onClick={(e) => {
                        // the phone and extension widgets keep their own clicks
                        if ((e.target as HTMLElement).closest('.phone-line, .ext-slot, a, button')) return;
                        props.onShowInfo?.();
                      }}
                    >
                      <h3 title={label() && label()!.title !== chat().title ? chat().title : undefined}>{label()?.title ?? chat().title}</h3>
                      <div class="content-header-phone-row">
                        <span class={`status status-${connection.status}`}>
                          {statusText()}
                        </span>
                        <Show when={shownPhone(chat())}>{(phone) => <PhoneLine phone={phone()} />}</Show>
                        <Show when={label()?.subtitle}>
                          {(subtitle) => <span class="content-header-subtitle" title={subtitle()}>{subtitle()}</span>}
                        </Show>
                        <Show when={props.accountId}>
                          {(accountId) => <ExtensionSlot name="chat-header" context={chatContext(accountId(), chat())} />}
                        </Show>
                      </div>
                    </div>
                  </div>
                  <div class="content-header-actions">
                    <Switch>
                      <Match when={!settings.experimentalCalls}>{null}</Match>
                      <Match when={chat().chatType === 'user'}>
                  <button
                    class="icon-button"
                    title={t('call_audio')}
                    onClick={() => {
                      if (props.accountId) {
                        useCallStore.getState().requestCall(props.accountId, chat().id, chat().title, false);
                      }
                    }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />
                    </svg>
                  </button>
                  <button
                    class="icon-button"
                    title={t('call_video')}
                    onClick={() => {
                      if (props.accountId) {
                        useCallStore.getState().requestCall(props.accountId, chat().id, chat().title, true);
                      }
                    }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polygon points="23 7 16 12 23 17 23 7" />
                      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                    </svg>
                  </button>
                      </Match>
                      <Match when={true}>
                  <button
                    class="icon-button"
                    title={t('call_coming_soon')}
                    disabled
                    style={{ 'opacity': 0.4, 'cursor': 'not-allowed' }}
                    onClick={() => {}}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />
                    </svg>
                  </button>
                  <button
                    class="icon-button"
                    title={t('call_coming_soon')}
                    disabled
                    style={{ 'opacity': 0.4, 'cursor': 'not-allowed' }}
                    onClick={() => {}}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polygon points="23 7 16 12 23 17 23 7" />
                      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                    </svg>
                  </button>
                      </Match>
                    </Switch>
                    <button class="icon-button" title={t('search_messages')} onClick={toggleSearch}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                    </button>
                    <div style={{ 'position': 'relative' }} ref={(el) => { menu = el; }}>
                      <button class="icon-button" title={t('more_options')} onClick={() => setShowMenu((p) => !p)}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="6" r="1" fill="currentColor" stroke="none" />
                          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
                          <circle cx="12" cy="18" r="1" fill="currentColor" stroke="none" />
                        </svg>
                      </button>
                      <Show when={showMenu()}>
                        <div class="chat-options-menu">
                          <button class="chat-options-menu-item" onClick={() => { props.onShowInfo?.(); setShowMenu(false); }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 5h12M9 3v2M5 5c1 5 4 8 8 10M13 5c-1 5-4 8-8 10M14 21l4-10 4 10M16 17h4" /></svg>
                            {t('translation_title')}
                          </button>
                          <button class="chat-options-menu-item" onClick={() => { props.onShowInfo?.(); setShowMenu(false); }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>
                            {t('info')}
                          </button>
                          <button class="chat-options-menu-item" onClick={() => { useMuteStore.getState().toggleMute(chat().id); setShowMenu(false); }}>
                            <Show
                              when={isMuted()}
                              fallback={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z" /><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></svg>}
                            >
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07" /></svg>
                            </Show>
                            {isMuted() ? t('unmute') : t('mute')}
                          </button>
                          <div class="chat-options-menu-separator" />
                          <button class="chat-options-menu-item danger" onClick={() => { setShowDeleteConfirm(true); setShowMenu(false); }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /></svg>
                            {t('delete_and_leave')}
                          </button>
                        </div>
                      </Show>
                    </div>
                  </div>
                </>
              }
            >
              <div class="header-search">
                <div class="header-search-nav">
                  <button class="icon-button icon-button-sm" onClick={() => navigateResult('prev')} title={t('previous')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15" /></svg>
                  </button>
                  <button class="icon-button icon-button-sm" onClick={() => navigateResult('next')} title={t('next')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9" /></svg>
                  </button>
                </div>
                <input
                  ref={focusOnMount}
                  type="text"
                  class="header-search-input"
                  placeholder={t('search')}
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                  onKeyDown={handleSearchKeyDown}
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                />
                <div class="header-search-info">
                  <Switch>
                    <Match when={searchQuery().trim() && searchResults().length > 0}>
                      <span class="search-status">{currentResultIndex() + 1} / {searchResults().length}</span>
                    </Match>
                    <Match when={searching()}>
                      <span class="search-status">...</span>
                    </Match>
                    <Match when={searchQuery().trim()}>
                      <span class="search-status">0</span>
                    </Match>
                  </Switch>
                </div>
                <button class="icon-button" onClick={toggleSearch} title={t('close_search_header')}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
            </Show>
          </header>
          <Show when={props.accountId}>
            {(accountId) => <ExtensionSlot name="chat-banner" context={chatContext(accountId(), chat())} />}
          </Show>
          <Show when={showDeleteConfirm()}>
            <div class="confirm-dialog-overlay" onClick={() => setShowDeleteConfirm(false)}>
              <div class="confirm-dialog" onClick={(e) => e.stopPropagation()}>
                <h3>{t('delete_and_leave')}</h3>
                <p>{t('delete_confirm')}</p>
                <div class="confirm-dialog-actions">
                  <button class="confirm-dialog-btn cancel" onClick={() => setShowDeleteConfirm(false)}>
                    {t('cancel')}
                  </button>
                  <button class="confirm-dialog-btn danger" onClick={async () => {
                    try {
                      await invoke('delete_and_leave_chat', { accountId: props.accountId, chatId: chat().id });
                      props.onDeleteChat?.();
                    } catch (err) {
                      console.error('Failed to delete chat:', err);
                    }
                    setShowDeleteConfirm(false);
                  }}>
                    {t('delete_and_leave')}
                  </button>
                </div>
              </div>
            </div>
          </Show>
        </>
      )}
    </Show>
  );
};
