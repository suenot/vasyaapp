import { createEffect, createSignal, For, Match, Switch } from 'solid-js';
import { RowsSkeleton } from '../common/Skeleton';
import { invoke } from '../../transport';
import { ForumTopic } from '../../types/telegram';
import { t } from '../../i18n';
import './TopicList.css';

interface TopicListProps {
  accountId: string;
  chatId: number;
  onTopicClick: (topic: ForumTopic) => void;
  /** A topic to open as soon as the list loads (named by the address); null when it is not there. */
  openTopicId?: number;
  onOpenTopic?: (topic: ForumTopic | null) => void;
}

// Topic icon colors from Telegram's palette
const TOPIC_COLORS: Record<number, string> = {
  0x6FB9F0: '#6FB9F0',
  0xFFD67E: '#FFD67E',
  0xCB86DB: '#CB86DB',
  0x8EEE98: '#8EEE98',
  0xFF93B2: '#FF93B2',
  0xFB6F5F: '#FB6F5F',
};

function getTopicColor(iconColor: number): string {
  return TOPIC_COLORS[iconColor] || `#${iconColor.toString(16).padStart(6, '0')}`;
}

const TopicItem = (props: { topic: ForumTopic; onClick: (topic: ForumTopic) => void }) => (
  <div class={`topic-item${props.topic.isClosed ? ' closed' : ''}`} onClick={() => props.onClick(props.topic)}>
    <div class="topic-icon" style={{ 'background-color': getTopicColor(props.topic.iconColor) }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
      </svg>
    </div>
    <div class="topic-info">
      <div class="topic-title-row">
        <span class="topic-title">{props.topic.title}</span>
        {props.topic.isPinned && <span class="topic-badge pinned">{t('topic_pinned')}</span>}
        {props.topic.isClosed && <span class="topic-badge closed">{t('topic_closed')}</span>}
      </div>
    </div>
    {props.topic.unreadCount > 0 && <div class="topic-unread">{props.topic.unreadCount}</div>}
  </div>
);

export const TopicList = (props: TopicListProps) => {
  const [topics, setTopics] = createSignal<ForumTopic[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal('');

  createEffect(
    () => [props.accountId, props.chatId] as const,
    ([accountId, chatId]) => {
      let cancelled = false;
      setLoading(true);
      setError('');
      invoke<ForumTopic[]>('get_forum_topics', { accountId, chatId })
        .then((result) => {
          if (cancelled) return;
          // Sort: pinned first, then by topMessage descending
          const sorted = result.sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            return b.topMessage - a.topMessage;
          });
          setTopics(sorted);
          const wanted = props.openTopicId;
          if (wanted !== undefined) props.onOpenTopic?.(sorted.find((topic) => topic.id === wanted) ?? null);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('[TopicList] Failed to load topics:', err);
          setError(String(err));
          if (props.openTopicId !== undefined) props.onOpenTopic?.(null);
        })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
    },
  );

  return (
    <div class="topic-list">
      <Switch>
        <Match when={loading()}><RowsSkeleton rows={4} /></Match>
        <Match when={error()}>
          <div class="topic-list-empty" style={{ 'color': 'var(--error-color)' }}>{error()}</div>
        </Match>
        <Match when={topics().length === 0}>
          <div class="topic-list-empty">{t('topics_empty')}</div>
        </Match>
        <Match when={true}>
          <For each={topics()}>{(topic) => <TopicItem topic={topic} onClick={props.onTopicClick} />}</For>
        </Match>
      </Switch>
    </div>
  );
};
