import { createEffect, createMemo, createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js';
import { MessageListSkeleton } from '../common/Skeleton';
import { invoke, getTransport } from '../../transport';
import { cachedMessages, isChannel, onSyncedMessages } from '../../data/sync';
import { useComposerDraftStore } from '../../store/composerDraftStore';
import { useMessagesStore, MessageBase } from '../../store/messagesStore';
import { useSelectionStore } from '../../store/selectionStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useTauriEvent } from '../../hooks/useTauriEvent';
import { useMergedMessages, MergedMessageGroup } from '../../hooks/useMergedMessages';
import { Message } from '../../types/telegram';
import { MediaAttachment } from './MediaAttachment';
import { MessageInput } from './MessageInput';
import { MessageContextMenu } from './MessageContextMenu';
import { SelectionBar } from './SelectionBar';
import { hasMarkdown } from './MarkdownRenderer';
import { ForwardDialog } from './ForwardDialog';
import { currentLanguage, t } from '../../i18n';
import { createVirtualList } from '../../ui/virtual';
import './MessageList.css';
import { TranslatedText } from './TranslatedText';
import { manualKey, useManualTranslationStore } from '../../store/manualTranslation';
import { peerLanguage, translationTargets } from '../../utils/peerLanguage';
import { translationChatKey, translationSessionKey } from '../../store/translationStore';

interface MessageListProps {
  accountId: string;
  chatId: number;
  chatTitle: string;
  chatType?: 'user' | 'group' | 'channel';
  highlightedMessageId?: number | null;
  topicId?: number;
  onBackToTopics?: () => void;
  /** Receives the imperative API once (replaces the React forwardRef). */
  handle?: (handle: MessageListHandle) => void;
}

export interface MessageListHandle {
  scrollToMessage: (messageId: number) => void;
}

// Media info from real-time events (no file_path — not downloaded yet)
interface MediaInfoEvent {
  mediaType: string;
  fileSize?: number;
  mimeType?: string;
}

// Event payload types matching Rust updates.rs (camelCase via serde rename_all)
interface NewMessageEvent {
  accountId: string;
  chatId: number;
  id: number;
  text: string | null;
  date: number;
  isOutgoing: boolean;
  fromUserId?: number;
  senderName?: string;
  senderAvatar?: string;
  hasMedia: boolean;
  mediaType?: string;
  media?: MediaInfoEvent[];
}

interface MessageDeletedEvent {
  accountId: string;
  chatId: number;
  messageIds: number[];
}

const formatTime = (timestamp: number) =>
  new Date(timestamp * 1000).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

// Local midnight (ms) for a unix-seconds timestamp — used to bucket messages by day.
const startOfDay = (timestamp: number) => {
  const d = new Date(timestamp * 1000);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

const isSameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);

// Telegram-style day divider label: Today / Yesterday / "10 June" / "10 June 2024".
const formatDaySeparator = (
  timestamp: number,
  language: string,
  todayLabel: string,
  yesterdayLabel: string,
): string => {
  const diffDays = Math.round((startOfDay(Date.now() / 1000) - startOfDay(timestamp)) / 86400000);
  if (diffDays === 0) return todayLabel;
  if (diffDays === 1) return yesterdayLabel;
  const d = new Date(timestamp * 1000);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(language, {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
};

// 8 sender colors for group chats (Telegram-style palette)
const SENDER_COLORS = [
  '#E17076', // red
  '#7BC862', // green
  '#E5CA77', // yellow
  '#65AADD', // blue
  '#A695E7', // purple
  '#EE7AE6', // pink
  '#6EC9CB', // cyan
  '#FAA774', // orange
];

function getSenderColor(userId: number): string {
  return SENDER_COLORS[Math.abs(userId) % SENDER_COLORS.length];
}

// Generate initials for avatar fallback
function getInitials(name?: string, userId?: number): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }
  if (userId) {
    return String.fromCharCode(65 + (Math.abs(userId) % 26));
  }
  return '?';
}

// Message grouping: messages from same sender within 3 minutes
const GROUP_TIME_THRESHOLD = 3 * 60; // seconds

interface GroupInfo {
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
}

function computeGrouping(messages: MessageBase[]): GroupInfo[] {
  const result: GroupInfo[] = new Array(messages.length);
  for (let i = 0; i < messages.length; i++) {
    const curr = messages[i];
    const prev = i > 0 ? messages[i - 1] : null;
    const next = i < messages.length - 1 ? messages[i + 1] : null;

    const sameSenderAsPrev = prev
      && prev.is_outgoing === curr.is_outgoing
      && prev.from_user_id === curr.from_user_id
      && Math.abs(curr.date - prev.date) < GROUP_TIME_THRESHOLD;

    const sameSenderAsNext = next
      && next.is_outgoing === curr.is_outgoing
      && next.from_user_id === curr.from_user_id
      && Math.abs(next.date - curr.date) < GROUP_TIME_THRESHOLD;

    result[i] = {
      isFirstInGroup: !sameSenderAsPrev,
      isLastInGroup: !sameSenderAsNext,
    };
  }
  return result;
}

// --- Pieces shared by single and merged message rows ---

function bubbleCornerClass(outgoing: boolean, first: boolean, last: boolean): string {
  const side = outgoing ? 'out' : 'in';
  if (first && last) return `bubble-single-${side}`;
  if (first) return `bubble-first-${side}`;
  if (last) return `bubble-last-${side}`;
  return `bubble-mid-${side}`;
}

interface RowFlags {
  isHighlighted?: boolean;
  isGroupChat: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  isSelected: boolean;
  isSelectionMode: boolean;
}

function rowClass(message: MessageBase, f: RowFlags): string {
  return `message ${message.is_outgoing ? 'outgoing' : 'incoming'} ${f.isFirstInGroup ? 'group-start' : 'group-continue'}${f.isHighlighted ? ' highlighted' : ''}${f.isSelected ? ' selected' : ''}${f.isSelectionMode ? ' selection-mode' : ''}`;
}

const senderColorOf = (message: MessageBase) =>
  message.from_user_id ? getSenderColor(message.from_user_id) : SENDER_COLORS[0];

/** Avatar column for incoming group messages; the avatar sits on the last message of a run. */
const AvatarColumn = (props: { message: MessageBase; show: boolean }) => (
  <div class="message-avatar-col">
    <Show when={props.show && props.message.from_user_id} fallback={<div class="message-avatar-spacer" />}>
      <div class="message-avatar" style={{ 'background-color': senderColorOf(props.message) }}>
        <Show when={props.message.sender_avatar} fallback={getInitials(props.message.sender_name, props.message.from_user_id)}>
          {(src) => <img class="message-avatar-img" src={getTransport().convertFileSrc(src())} alt="" />}
        </Show>
      </div>
    </Show>
  </div>
);

const SenderName = (props: { message: MessageBase }) => (
  <div class="message-sender-name" style={{ 'color': senderColorOf(props.message) }}>
    {props.message.sender_name || `User ${props.message.from_user_id}`}
  </div>
);

const StatusIcon = (props: { status?: string }) => (
  <span class="message-status">
    <Switch
      fallback={
        <svg class="status-icon status-sent" viewBox="0 0 16 11" width="16" height="11">
          <path d="M11.5 0.5L4.5 7.5L1.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M14.5 0.5L7.5 7.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>
        </svg>
      }
    >
      <Match when={props.status === 'sending'}>
        <svg class="status-icon" viewBox="0 0 16 16" width="16" height="16">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="25" stroke-dashoffset="8">
            <animateTransform attributeName="transform" type="rotate" from="0 8 8" to="360 8 8" dur="1s" repeatCount="indefinite"/>
          </circle>
        </svg>
      </Match>
      <Match when={props.status === 'failed'}>
        <span class="status-failed">!</span>
      </Match>
    </Switch>
  </span>
);

const SelectionCheckbox = (props: { selected: boolean }) => (
  <div class="message-checkbox-col">
    <div class={`message-checkbox ${props.selected ? 'checked' : ''}`}>
      <Show when={props.selected}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </Show>
    </div>
  </div>
);

interface MessageItemProps extends RowFlags {
  message: MessageBase;
  accountId: string;
  chatId: number;
  renderMarkdown: boolean;
  onToggleSelect: (id: number) => void;
  onContextMenu: (e: MouseEvent, message: MessageBase) => void;
}

// One message row. Solid updates only the parts whose inputs change, so no memo wrapper is needed.
const MessageItem = (props: MessageItemProps) => {
  const corner = () => bubbleCornerClass(props.message.is_outgoing, props.isFirstInGroup, props.isLastInGroup);
  const hasMedia = () => !!props.message.media && props.message.media.length > 0;

  const handleClick = (e: MouseEvent) => {
    // Modifier clicks are handled at the container level (mousedown)
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (props.isSelectionMode) {
      props.onToggleSelect(props.message.id);
    }
  };

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    props.onContextMenu(e, props.message);
  };

  return (
    <div
      class={rowClass(props.message, props)}
      data-message-id={props.message.id}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
    >
      <Show when={props.isGroupChat && !props.message.is_outgoing}>
        <AvatarColumn message={props.message} show={props.isLastInGroup} />
      </Show>

      <div class="message-content">
        {/* Sender name for group chats */}
        <Show when={props.isGroupChat && !props.message.is_outgoing && props.isFirstInGroup && props.message.from_user_id}>
          <SenderName message={props.message} />
        </Show>

        <Show when={hasMedia()}>
          <div class={`message-media-standalone ${corner()}`}>
            <For each={props.message.media} keyed={false}>
              {(media) => (
                <MediaAttachment
                  media={media()}
                  accountId={props.accountId}
                  chatId={props.chatId}
                  messageId={props.message.id}
                  messageText={props.message.text}
                />
              )}
            </For>
          </div>
        </Show>

        <Switch>
          <Match when={props.message.text}>
            {(text) => (
              <div class={`message-bubble ${corner()}`}>
                <div class="message-text">
                  <TranslatedText accountId={props.accountId} chatId={props.chatId} messageId={props.message.id} text={text()} outgoing={props.message.is_outgoing} markdown={props.renderMarkdown} />
                </div>
                <div class="message-meta">
                  <span class="message-time">{formatTime(props.message.date)}</span>
                  <Show when={props.message.is_outgoing}>
                    <StatusIcon status={props.message._status} />
                  </Show>
                </div>
              </div>
            )}
          </Match>
          <Match when={hasMedia()}>
            <div class="message-meta-standalone">{formatTime(props.message.date)}</div>
          </Match>
          <Match when={true}>
            <div class={`message-bubble ${corner()}`}>
              <div class="message-text text-muted">(empty message)</div>
              <div class="message-meta">
                <span class="message-time">{formatTime(props.message.date)}</span>
              </div>
            </div>
          </Match>
        </Switch>
      </div>

      {/* Selection checkbox (right side) */}
      <Show when={props.isSelectionMode}>
        <SelectionCheckbox selected={props.isSelected} />
      </Show>
    </div>
  );
};

interface MergedMessageItemProps extends RowFlags {
  group: MergedMessageGroup;
  accountId: string;
  chatId: number;
  renderMarkdown: boolean;
  onToggleSelect: (id: number) => void;
  onContextMenu: (e: MouseEvent, message: MessageBase) => void;
}

// A run of merged messages shown as one bubble.
const MergedMessageItem = (props: MergedMessageItemProps) => {
  const [expanded, setExpanded] = createSignal(false);
  const message = () => props.group.display;
  const mergeCount = () => props.group.messages.length;
  const corner = () => bubbleCornerClass(message().is_outgoing, props.isFirstInGroup, props.isLastInGroup);

  const handleClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (props.isSelectionMode) {
      // In selection mode, toggle all messages in the group
      for (const m of props.group.messages) {
        props.onToggleSelect(m.id);
      }
    }
  };

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    // Context menu uses the first message but with merged text
    props.onContextMenu(e, { ...message(), text: props.group.mergedText });
  };

  const handleToggleExpanded = (e: MouseEvent) => {
    e.stopPropagation();
    setExpanded((v) => !v);
  };

  return (
    <div
      class={rowClass(message(), props)}
      data-message-id={message().id}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
    >
      <Show when={props.isGroupChat && !message().is_outgoing}>
        <AvatarColumn message={message()} show={props.isLastInGroup} />
      </Show>

      <div class="message-content">
        <Show when={props.isGroupChat && !message().is_outgoing && props.isFirstInGroup && message().from_user_id}>
          <SenderName message={message()} />
        </Show>

        <div class={`message-bubble ${corner()}`}>
          <Show
            when={expanded()}
            fallback={
              <div class="message-text">
                <TranslatedText accountId={props.accountId} chatId={props.chatId} messageId={message().id} text={props.group.mergedText} outgoing={message().is_outgoing} markdown={props.renderMarkdown} />
              </div>
            }
          >
            <div class="merged-expanded">
              <For each={props.group.messages} keyed={(m) => m.id}>
                {(m, i) => (
                  <div class="merged-expanded-part">
                    <div class="message-text">
                      <Show when={m().text}>
                        {(text) => <TranslatedText accountId={props.accountId} chatId={props.chatId} messageId={m().id} text={text()} outgoing={m().is_outgoing} markdown={props.renderMarkdown} />}
                      </Show>
                    </div>
                    <Show when={i() < props.group.messages.length - 1}><div class="merged-separator" /></Show>
                  </div>
                )}
              </For>
            </div>
          </Show>
          <div class="message-meta">
            <span
              class="merged-indicator"
              title={t('messages_merged', { n: String(mergeCount()) })}
              onClick={handleToggleExpanded}
            >
              <span class="merged-dot" />
              <span class="merged-count">{mergeCount()}</span>
            </span>
            <span class="message-time">{formatTime(message().date)}</span>
            <Show when={message().is_outgoing}>
              <StatusIcon status={message()._status} />
            </Show>
          </div>
        </div>
      </div>

      <Show when={props.isSelectionMode}>
        <SelectionCheckbox selected={props.isSelected} />
      </Show>
    </div>
  );
};

const EMPTY_MESSAGES: MessageBase[] = [];

// Context menu state
interface ContextMenuState {
  x: number;
  y: number;
  message: MessageBase;
}

function copyMessagesText(messages: MessageBase[]): string {
  return messages
    .slice()
    .sort((a, b) => a.date - b.date)
    .map((m) => {
      const name = m.sender_name || (m.is_outgoing ? t('chat_you') : `User ${m.from_user_id || ''}`);
      const time = formatTime(m.date);
      return `[${time}] ${name}: ${m.text || `(${t('media_generic')})`}`;
    })
    .join('\n');
}

export const MessageList = (props: MessageListProps) => {
  const historyScope = createMemo(() => `${translationSessionKey()}:${translationChatKey(props.accountId, props.chatId)}:${props.topicId ?? ''}`);
  let mounted = true;
  onCleanup(() => { mounted = false; });
  const [loadedScope, setLoadedScope] = createSignal<string | null>(null);
  const messagesState = useMessagesStore();
  const settings = useSettingsStore();
  const selection = useSelectionStore();
  const messagesApi = () => useMessagesStore.getState();
  const selectionApi = () => useSelectionStore.getState();
  // The existing message store is keyed only by peer ID. Do not translate another account's cached rows.
  const messages = createMemo(() =>
    loadedScope() === historyScope() ? (messagesState.messagesByChat[props.chatId] ?? EMPTY_MESSAGES) : EMPTY_MESSAGES);
  const mergedGroups = useMergedMessages(messages, () => settings.mergeMessages);
  let container: HTMLDivElement | undefined;
  let pendingScroll: number | null = null;

  // Virtualize the message list: only on-screen bubbles are in the DOM.
  // Heights vary wildly (text/media/voice/merged/markdown) so each row is
  // measured (measureElement); the estimate only seeds the initial scrollbar.
  const list = createVirtualList<HTMLDivElement, HTMLDivElement>(() => {
    const groups = mergedGroups();
    return {
      count: groups.length,
      getScrollElement: () => container ?? null,
      estimateSize: () => 72,
      overscan: 6,
      getItemKey: (index: number) => {
        const g = groups[index];
        return g.messages.length > 1 ? `merged-${g.display.id}` : g.display.id;
      },
    };
  });

  // Scroll to the newest message (bottom of the list).
  const scrollToBottom = (behavior: 'auto' | 'smooth' = 'auto') => {
    const count = mergedGroups().length;
    if (count === 0) return;
    list.scrollToIndex(count - 1, { align: 'end', behavior });
  };

  // When prepending older history, remember the previously-top message id so we
  // can restore the scroll anchor once the list grows (avoids a jump).
  let prependAnchor: number | null = null;

  const isGroupChat = () => props.chatType === 'group';

  // Drag selection state
  let isDragging = false;
  let dragSelectedIds = new Set<number>();

  // Context menu state
  const [contextMenu, setContextMenu] = createSignal<ContextMenuState | null>(null);
  const manualTranslations = useManualTranslationStore();
  /** The languages to translate into: the app's, English, and the contact's (from the phone number). */
  const targets = createMemo(() => translationTargets(currentLanguage(), peerLanguage(props.accountId, props.chatId, props.chatTitle, props.chatType)));

  // Forward dialog state
  const [forwardMessageIds, setForwardMessageIds] = createSignal<number[] | null>(null);

  // Per-message markdown overrides: messageId -> true (force render) | false (force plain)
  const [markdownOverrides, setMarkdownOverrides] = createSignal<Record<number, boolean>>({});

  const handleToggleMarkdown = (messageId: number) => {
    setMarkdownOverrides((prev) => {
      const current = prev[messageId];
      if (current === undefined) {
        // No override yet — toggle opposite of global mode
        return { ...prev, [messageId]: useSettingsStore.getState().markdownMode !== 'rendered' };
      }
      // Remove override (revert to global)
      const { [messageId]: _, ...rest } = prev;
      return rest;
    });
  };

  // Determine if a specific message should render markdown
  const shouldRenderMarkdown = (messageId: number, text?: string): boolean => {
    if (!text || !hasMarkdown(text)) return false;
    const override = markdownOverrides()[messageId];
    if (override !== undefined) return override;
    return settings.markdownMode === 'rendered';
  };

  // Exit selection mode when switching chats
  createEffect(() => props.chatId, () => {
    selectionApi().exitSelectionMode();
  });

  // Helper: find message ID from a DOM element at coordinates
  const getMessageIdFromPoint = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const messageEl = (el as HTMLElement).closest('[data-message-id]');
    if (!messageEl) return null;
    const id = Number(messageEl.getAttribute('data-message-id'));
    return isNaN(id) ? null : id;
  };

  // Drag selection: mousedown on a message starts drag
  const handleContainerMouseDown = (e: MouseEvent) => {
    // Only left mouse button, ignore if target is interactive
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('a, button, input, textarea, video, audio')) return;

    const messageId = getMessageIdFromPoint(e.clientX, e.clientY);
    if (messageId === null) return;
    const sel = selectionApi();

    // Cmd/Ctrl+Click: toggle single message
    if (e.metaKey || e.ctrlKey) {
      e.preventDefault();
      if (!sel.isSelectionMode) {
        sel.enterSelectionMode(messageId);
      } else {
        sel.toggleMessage(messageId);
      }
      return;
    }

    // Shift+Click: range select
    if (e.shiftKey) {
      e.preventDefault();
      const orderedIds = messages().map((m) => m.id);
      if (!sel.isSelectionMode) {
        sel.enterSelectionMode(messageId);
      } else if (sel.lastSelectedId !== null) {
        sel.selectRange(orderedIds, sel.lastSelectedId, messageId);
      } else {
        sel.selectMessage(messageId);
      }
      return;
    }

    // Plain mousedown: start drag selection (only if already in selection mode
    // or will enter on drag). We start tracking but only commit on move.
    isDragging = true;
    dragSelectedIds = new Set([messageId]);

    // Add container class to prevent text selection during drag
    container?.classList.add('dragging-selection');
  };

  // Drag selection: mousemove adds messages under cursor
  const handleContainerMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    const messageId = getMessageIdFromPoint(e.clientX, e.clientY);
    if (messageId === null || dragSelectedIds.has(messageId)) return;
    dragSelectedIds.add(messageId);
    const sel = selectionApi();

    // Enter selection mode on first drag over a second message
    if (!sel.isSelectionMode && dragSelectedIds.size >= 2) {
      // Enter with all dragged IDs
      sel.enterSelectionMode();
      for (const id of dragSelectedIds) {
        selectionApi().selectMessage(id);
      }
    } else if (sel.isSelectionMode) {
      sel.selectMessage(messageId);
    }
  };

  // Drag selection: mouseup ends drag
  const handleMouseUp = () => {
    if (!isDragging) return;
    isDragging = false;
    container?.classList.remove('dragging-selection');
    // A single click without a drag is toggled by the row's click handler;
    // a drag has already selected its messages.
    dragSelectedIds = new Set();
  };
  window.addEventListener('mouseup', handleMouseUp);
  onCleanup(() => window.removeEventListener('mouseup', handleMouseUp));

  // Escape leaves selection mode; Ctrl+C / Cmd+C copies the selected messages.
  const handleKeyDown = (e: KeyboardEvent) => {
    const sel = selectionApi();
    if (e.key === 'Escape' && sel.isSelectionMode && !e.defaultPrevented) {
      e.preventDefault();
      sel.exitSelectionMode();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'c' && sel.isSelectionMode && sel.selectedMessageIds.size > 0) {
      e.preventDefault();
      const ids = sel.selectedMessageIds;
      void navigator.clipboard.writeText(copyMessagesText(messages().filter((m) => ids.has(m.id))));
    }
  };
  window.addEventListener('keydown', handleKeyDown);
  onCleanup(() => window.removeEventListener('keydown', handleKeyDown));

  const reportActionError = (error: unknown) => {
    useComposerDraftStore.getState().update(historyScope(), { error: error instanceof Error ? error.message : String(error) });
  };

  const handleContextReply = (messageId: number) => {
    const target = messages().find((m) => m.id === messageId);
    const preview = (target?.text || `(${t('media_generic')})`).replace(/\s+/g, ' ').slice(0, 80);
    useComposerDraftStore.getState().update(historyScope(), { replyTo: { id: messageId, preview }, editing: null });
  };

  const deleteMessages = async (ids: number[]) => {
    if (ids.length === 0 || !window.confirm(t(ids.length === 1 ? 'message_delete_confirm' : 'message_delete_confirm_many'))) return;
    const accountId = props.accountId;
    const chatId = props.chatId;
    try {
      for (let i = 0; i < ids.length; i += 100) {
        await getTransport().call('delete_messages', { accountId, chatId, messageIds: ids.slice(i, i + 100) });
      }
      ids.forEach((id) => messagesApi().removeMessage(chatId, id));
    } catch (error) { reportActionError(error); }
  };

  const handleContextPin = (messageId: number) => {
    getTransport().call('pin_message', { accountId: props.accountId, chatId: props.chatId, messageId, pinned: true }).catch(reportActionError);
  };

  const handleContextEdit = (messageId: number) => {
    const target = messages().find((m) => m.id === messageId);
    if (!target || !target.is_outgoing || !target.text) return;
    useComposerDraftStore.getState().update(historyScope(), { editing: { id: messageId }, replyTo: null, text: target.text, error: null });
  };

  // Selection bar handlers
  const handleSelectionCopy = (ids: number[]) => {
    void navigator.clipboard.writeText(copyMessagesText(messages().filter((m) => ids.includes(m.id))));
    selectionApi().exitSelectionMode();
  };

  const handleSelectionForward = (ids: number[]) => {
    setForwardMessageIds(ids);
    selectionApi().exitSelectionMode();
  };

  const handleSelectionDelete = (ids: number[]) => {
    void deleteMessages(ids);
    selectionApi().exitSelectionMode();
  };

  // Grouping uses the display message of each merged group.
  const groupInfos = createMemo(() => computeGrouping(mergedGroups().map((g) => g.display)));

  // Imperative API for the parent (search jumps).
  props.handle?.({
    scrollToMessage: (messageId: number) => {
      // If the message is already loaded, scroll its virtualized row into view.
      const idx = mergedGroups().findIndex((g) => g.messages.some((m) => m.id === messageId));
      if (idx >= 0) {
        list.scrollToIndex(idx, { align: 'center' });
        return;
      }
      // Not loaded — fetch messages around this ID; the pending effect scrolls.
      const scope = historyScope();
      const chatId = props.chatId;
      pendingScroll = messageId;
      invoke<Message[]>('get_messages', {
        accountId: props.accountId,
        chatId,
        offsetId: messageId + 1,
        limit: 50,
        topicId: props.topicId,
      }).then((fetched) => {
        if (!mounted || historyScope() !== scope) return;
        if (fetched.length > 0) {
          messagesApi().setMessages(chatId, fetched.reverse());
          messagesApi().setHasMore(chatId, true);
        }
      }).catch((err) => {
        console.error('[MessageList] Failed to load messages for search:', err);
        pendingScroll = null;
      });
    },
  });

  // Scroll to a pending target (search jump) once its message is loaded.
  // Restore the scroll anchor after older history was prepended.
  // Both run after the virtualizer has picked up the new row count (its effect is created first).
  createEffect(mergedGroups, (groups) => {
    if (pendingScroll != null) {
      const targetId = pendingScroll;
      const idx = groups.findIndex((g) => g.messages.some((m) => m.id === targetId));
      if (idx >= 0) {
        pendingScroll = null;
        requestAnimationFrame(() => list.scrollToIndex(idx, { align: 'center' }));
      }
    }
    if (prependAnchor != null) {
      const anchorId = prependAnchor;
      prependAnchor = null;
      const idx = groups.findIndex((g) => g.messages.some((m) => m.id === anchorId));
      if (idx >= 0) list.scrollToIndex(idx, { align: 'start' });
    }
  });

  let loadingMore = false;
  const [loadingOlder, setLoadingOlder] = createSignal(false);
  const [loadingInitial, setLoadingInitial] = createSignal(true);
  let initialLoadDone = false;
  let prevMessagesLength = 0;

  // Load initial messages for the chat (and again when the chat or topic changes).
  createEffect(
    () => ({ accountId: props.accountId, chatId: props.chatId, topicId: props.topicId, scope: historyScope() }),
    ({ accountId, chatId, topicId, scope }) => {
      let cancelled = false;
      // Reset state for new chat
      initialLoadDone = false;
      setLoadingInitial(true);
      prevMessagesLength = 0; // Reset length tracker so it triggers auto-scroll on load

      // The local copy (remote mode) fills the screen at once; the server's page replaces it.
      let fromCache = false;
      if (topicId == null) {
        void cachedMessages(accountId, chatId, 50).then((rows) => {
          if (cancelled || initialLoadDone || rows.length === 0) return;
          fromCache = true;
          messagesApi().setMessages(chatId, rows);
          messagesApi().setHasMore(chatId, true);
          setLoadedScope(scope);
          setLoadingInitial(false);
          requestAnimationFrame(() => scrollToBottom('auto'));
        });
      }

      const load = async () => {
        try {
          const fetched = await invoke<Message[]>('get_messages', { accountId, chatId, limit: 50, topicId });
          if (cancelled) return;
          const page: MessageBase[] = fetched.reverse();
          if (fromCache) {
            // Keep what the screen got meanwhile: older pages scrolled in and messages being sent.
            const oldest = page.length === 50 ? page[0].id : -Infinity;
            const shown = useMessagesStore.getState().messagesByChat[chatId] ?? [];
            const older = shown.filter((m) => !m._optimistic && m.id < oldest);
            const sending = shown.filter((m) => m._optimistic);
            messagesApi().setMessages(chatId, [...older, ...page, ...sending]);
          } else {
            messagesApi().setMessages(chatId, page);
          }
          setLoadedScope(scope);
          if (!fromCache || page.length < 50) messagesApi().setHasMore(chatId, fetched.length === 50);

          // Mark messages as read after loading (send read acknowledgement to Telegram)
          if (fetched.length > 0) {
            const maxId = Math.max(...fetched.map((m) => m.id));
            invoke('mark_messages_read', { accountId, chatId, maxId }).catch((err: unknown) => {
              console.error('[MessageList] Failed to mark as read on load:', err);
            });
          }
        } catch (err) {
          // A load for a chat that is no longer open (switched, reloaded) does not matter.
          if (!cancelled) console.error('[MessageList] Failed to load messages:', err);
        } finally {
          if (!cancelled) {
            setLoadingInitial(false);
            initialLoadDone = true;
            // Scroll to the bottom once the first page is laid out (unless the user scrolled up
            // through the cached copy meanwhile).
            const c = container;
            const nearBottom = !fromCache || !c || c.scrollHeight - c.scrollTop - c.clientHeight < 150;
            setTimeout(() => {
              if (nearBottom) scrollToBottom('auto');
              prevMessagesLength = useMessagesStore.getState().messagesByChat[chatId]?.length || 0;
            }, 50);
          }
        }
      };

      void load();
      return () => { cancelled = true; };
    },
  );

  // Scroll to bottom only on initial load (length went from 0 to N), not on prepend.
  createEffect(() => messages().length, (length) => {
    if (!initialLoadDone) return;
    if (prevMessagesLength === 0 && length > 0) {
      setTimeout(() => scrollToBottom('auto'), 0);
    }
    prevMessagesLength = length;
  });

  // Real-time: new message
  useTauriEvent<NewMessageEvent>('telegram:new-message', (evt) => {
    const accountId = props.accountId;
    const chatId = props.chatId;
    if (evt.chatId !== chatId || evt.accountId !== accountId) return;
    // Decide whether to follow the bottom BEFORE the new message grows the list:
    // only auto-scroll if it's our own message or the user is already near the
    // bottom — otherwise reading older history is no longer interrupted.
    const c = container;
    const nearBottom = c ? c.scrollHeight - c.scrollTop - c.clientHeight < 150 : true;
    // Convert event media info to the format expected by the store
    const media = evt.media?.map((m) => ({
      media_type: m.mediaType as any,
      file_size: m.fileSize,
      mime_type: m.mimeType,
    }));
    messagesApi().addMessage(chatId, {
      id: evt.id,
      chat_id: evt.chatId,
      from_user_id: evt.fromUserId,
      sender_name: evt.senderName || undefined,
      sender_avatar: evt.senderAvatar || undefined,
      text: evt.text || undefined,
      date: evt.date,
      is_outgoing: evt.isOutgoing,
      media,
    });
    if (evt.isOutgoing || nearBottom) {
      setTimeout(() => scrollToBottom('smooth'), 50);
    }

    // Auto-mark incoming messages as read since the user is viewing this chat
    if (!evt.isOutgoing) {
      invoke('mark_messages_read', { accountId, chatId, maxId: evt.id }).catch((err: unknown) => {
        console.error('[MessageList] Failed to auto-mark as read:', err);
      });
    }
  });

  // The server's change feed (remote mode): edits and deletions, and messages an event missed.
  onCleanup(onSyncedMessages((delta) => {
    const accountId = props.accountId;
    const chatId = props.chatId;
    if (delta.accountId !== accountId || loadedScope() !== historyScope()) return;
    const anyChat = delta.chatId === 0;
    if (anyChat ? props.chatType === 'channel' || isChannel(accountId, chatId) : delta.chatId !== chatId) return;
    const api = messagesApi();
    for (const id of delta.deletes) api.removeMessage(chatId, id);
    if (anyChat || delta.upserts.length === 0) return;
    const shown = useMessagesStore.getState().messagesByChat[chatId] ?? [];
    const byId = new Map(shown.map((m) => [m.id, m]));
    let newest = 0;
    for (const m of shown) if (!m._optimistic && m.id > newest) newest = m.id;
    const c = container;
    const nearBottom = c ? c.scrollHeight - c.scrollTop - c.clientHeight < 150 : true;
    let added = false;
    for (const m of delta.upserts) {
      const have = byId.get(m.id);
      if (have) {
        api.updateMessage(chatId, m.id, { ...m, media: m.media ?? have.media });
      } else if (props.topicId == null && m.id > newest) {
        api.addMessage(chatId, m);
        added = true;
      }
    }
    if (added && nearBottom) setTimeout(() => scrollToBottom('smooth'), 50);
  }));

  // Real-time: message deleted
  useTauriEvent<MessageDeletedEvent>('telegram:message-deleted', (evt) => {
    if (evt.chatId !== props.chatId || evt.accountId !== props.accountId) return;
    for (const id of evt.messageIds) {
      messagesApi().removeMessage(props.chatId, id);
    }
  });

  // Load older messages on scroll to top
  const handleScroll = async (e: Event & { currentTarget: HTMLDivElement }) => {
    const chatId = props.chatId;
    const current = messages();
    const hasMore = useMessagesStore.getState().hasMoreByChat[chatId] ?? true;
    if (e.currentTarget.scrollTop > 0 || !hasMore || loadingMore || current.length === 0) return;

    loadingMore = true;
    setLoadingOlder(true);
    const scope = historyScope();
    try {
      const oldest = current[0];
      const older = await invoke<Message[]>('get_messages', {
        accountId: props.accountId,
        chatId,
        offsetId: oldest.id,
        limit: 50,
        topicId: props.topicId,
      });
      if (!mounted || historyScope() !== scope) return;
      if (older.length === 0) {
        messagesApi().setHasMore(chatId, false);
      } else {
        // Remember the current top message so the virtualizer can restore the
        // scroll anchor after the prepended rows grow the list.
        prependAnchor = oldest.id;
        messagesApi().prependMessages(chatId, older.reverse());
        messagesApi().setHasMore(chatId, older.length === 50);
      }
    } catch (err) {
      console.error('[MessageList] Failed to load more:', err);
    } finally {
      loadingMore = false;
      if (mounted) setLoadingOlder(false);
    }
  };

  // Callback for MessageInput
  const handleMessageSent = (newMessage: Message) => {
    messagesApi().addMessage(props.chatId, newMessage);
    setTimeout(() => scrollToBottom('smooth'), 100);
  };

  const onRowContextMenu = (e: MouseEvent, message: MessageBase) => {
    setContextMenu({ x: e.clientX, y: e.clientY, message });
  };
  const onToggleSelect = (id: number) => selectionApi().toggleMessage(id);

  return (
    <div class="messages-wrapper">
      <Show when={props.onBackToTopics}>
        <button class="back-to-topics" onClick={() => props.onBackToTopics?.()}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          {props.chatTitle}
        </button>
      </Show>
      <div
        class="messages-container"
        ref={(el) => { container = el; }}
        onScroll={(e) => void handleScroll(e)}
        onMouseDown={handleContainerMouseDown}
        onMouseMove={handleContainerMouseMove}
      >
        <Show when={loadingOlder()}><div class="sk-older"><MessageListSkeleton count={3} /></div></Show>
        <Switch
          fallback={
            <div
              class="messages-list"
              style={{ 'height': `${list.totalSize()}px`, 'position': 'relative', 'width': '100%' }}
            >
              <For each={list.items()} keyed={(vi) => vi.key}>
                {(vi) => {
                  const index = () => vi().index;
                  const group = () => mergedGroups()[index()];
                  // Day divider above the first message of each calendar day.
                  const showDaySeparator = () => {
                    const g = group();
                    const prev = index() > 0 ? mergedGroups()[index() - 1] : null;
                    return !!g && (!prev || !isSameDay(prev.display.date, g.display.date));
                  };
                  const flags = () => {
                    const g = group();
                    const info = groupInfos()[index()];
                    const ids = selection.selectedMessageIds;
                    const merged = g.messages.length > 1;
                    return {
                      // For merged groups, selected / highlighted if ANY constituent is.
                      isSelected: merged ? g.messages.some((m) => ids.has(m.id)) : ids.has(g.display.id),
                      isHighlighted: merged
                        ? g.messages.some((m) => props.highlightedMessageId === m.id)
                        : props.highlightedMessageId === g.display.id,
                      isFirstInGroup: info?.isFirstInGroup ?? true,
                      isLastInGroup: info?.isLastInGroup ?? true,
                    };
                  };
                  return (
                    <div
                      data-index={index()}
                      ref={list.measureElement}
                      // flow-root contains the bubbles' margins so measureElement
                      // captures the full row height (incl. group spacing).
                      style={{
                        'position': 'absolute',
                        'top': '0px',
                        'left': '0px',
                        'width': '100%',
                        'transform': `translateY(${vi().start}px)`,
                        'display': 'flow-root',
                      }}
                    >
                      <Show when={showDaySeparator()}>
                        <div class="day-separator">
                          <span>{formatDaySeparator(group().display.date, currentLanguage(), t('today'), t('yesterday'))}</span>
                        </div>
                      </Show>
                      <Show when={group()}>
                        {(g) => (
                          <Show
                            when={g().messages.length > 1}
                            fallback={
                              <MessageItem
                                message={g().display}
                                accountId={props.accountId}
                                chatId={props.chatId}
                                isHighlighted={flags().isHighlighted}
                                isGroupChat={isGroupChat()}
                                isFirstInGroup={flags().isFirstInGroup}
                                isLastInGroup={flags().isLastInGroup}
                                isSelected={flags().isSelected}
                                isSelectionMode={selection.isSelectionMode}
                                renderMarkdown={shouldRenderMarkdown(g().display.id, g().display.text)}
                                onToggleSelect={onToggleSelect}
                                onContextMenu={onRowContextMenu}
                              />
                            }
                          >
                            <MergedMessageItem
                              group={g()}
                              accountId={props.accountId}
                              chatId={props.chatId}
                              isHighlighted={flags().isHighlighted}
                              isGroupChat={isGroupChat()}
                              isFirstInGroup={flags().isFirstInGroup}
                              isLastInGroup={flags().isLastInGroup}
                              isSelected={flags().isSelected}
                              isSelectionMode={selection.isSelectionMode}
                              renderMarkdown={shouldRenderMarkdown(g().display.id, g().mergedText)}
                              onToggleSelect={onToggleSelect}
                              onContextMenu={onRowContextMenu}
                            />
                          </Show>
                        )}
                      </Show>
                    </div>
                  );
                }}
              </For>
            </div>
          }
        >
          <Match when={loadingInitial() && messages().length === 0}>
            <MessageListSkeleton />
          </Match>
          <Match when={messages().length === 0}>
            <div class="messages-empty"><p>No messages in {props.chatTitle}</p></div>
          </Match>
        </Switch>
      </div>

      {/* Selection bar replaces input when in selection mode */}
      <Show
        when={selection.isSelectionMode}
        fallback={
          <MessageInput
            accountId={props.accountId}
            chatId={props.chatId}
            topicId={props.topicId}
            targets={targets()}
            onMessageSent={handleMessageSent}
          />
        }
      >
        <SelectionBar
          onCopy={handleSelectionCopy}
          onForward={handleSelectionForward}
          onDelete={handleSelectionDelete}
        />
      </Show>

      {/* Context menu */}
      <Show when={contextMenu()} keyed>
        {(menu) => (
          <MessageContextMenu
            x={menu.x}
            y={menu.y}
            messageId={menu.message.id}
            messageText={menu.message.text}
            isOutgoing={menu.message.is_outgoing}
            hasMedia={!!(menu.message.media && menu.message.media.length > 0)}
            isMarkdownRendered={shouldRenderMarkdown(menu.message.id, menu.message.text)}
            hasMarkdownContent={!!(menu.message.text && hasMarkdown(menu.message.text))}
            onClose={() => setContextMenu(null)}
            onReply={handleContextReply}
            onForward={(messageId: number) => setForwardMessageIds([messageId])}
            onSelect={(messageId: number) => selectionApi().enterSelectionMode(messageId)}
            onDelete={(messageId: number) => { void deleteMessages([messageId]); }}
            onPin={handleContextPin}
            onEdit={handleContextEdit}
            onCopyText={(text: string) => { void navigator.clipboard.writeText(text); }}
            onToggleMarkdown={handleToggleMarkdown}
            translateTargets={targets()}
            hasTranslation={!!manualTranslations.items[manualKey(props.accountId, props.chatId, menu.message.id)]}
            onTranslate={(messageId, target) => { void useManualTranslationStore.getState().translate(props.accountId, props.chatId, messageId, menu.message.text ?? '', target); }}
            onHideTranslation={(messageId) => useManualTranslationStore.getState().clear(props.accountId, props.chatId, messageId)}
          />
        )}
      </Show>

      <Show when={forwardMessageIds()} keyed>
        {(ids) => (
          <ForwardDialog
            accountId={props.accountId}
            fromChatId={props.chatId}
            messageIds={ids}
            onClose={() => setForwardMessageIds(null)}
          />
        )}
      </Show>
    </div>
  );
};
