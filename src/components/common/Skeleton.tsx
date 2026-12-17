import { For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { t } from '../../i18n';
import './Skeleton.css';

const len = (v: number | string | undefined): string | undefined => (typeof v === 'number' ? `${v}px` : v);

/** One grey shimmering block; size it with width / height / radius. */
export const Skeleton = (props: { width?: number | string; height?: number | string; radius?: number | string; class?: string }) => (
  <span
    class={'skeleton ' + (props.class ?? '')}
    style={{ 'width': len(props.width), 'height': len(props.height ?? 12), 'border-radius': len(props.radius ?? 6) }}
    aria-hidden="true"
  />
);

const Busy = (props: { children: JSX.Element; class: string }) => (
  <div class={props.class} role="status" aria-busy="true" aria-label={t('loading')}>
    {props.children}
  </div>
);

const NAME_WIDTHS = [62, 48, 70, 55, 66, 44, 58];
const TEXT_WIDTHS = [84, 72, 90, 65, 78, 70, 88];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Placeholder rows shaped like the chat list while a (new) account loads. */
export const ChatListSkeleton = (props: { rows?: number }) => (
  <Busy class="sk-chat-list">
    <For each={range(props.rows ?? 9)}>
      {(i) => (
        <div class="sk-chat">
          <Skeleton width={50} height={50} radius="50%" />
          <div class="sk-chat-lines">
            <div class="sk-chat-top">
              <Skeleton width={NAME_WIDTHS[i % NAME_WIDTHS.length] + '%'} height={14} />
              <Skeleton width={34} height={10} />
            </div>
            <Skeleton width={TEXT_WIDTHS[i % TEXT_WIDTHS.length] + '%'} height={12} />
          </div>
        </div>
      )}
    </For>
  </Busy>
);

const BUBBLES: Array<[boolean, number, number]> = [
  [false, 46, 1], [false, 62, 2], [true, 38, 1], [false, 54, 1], [true, 58, 2], [true, 30, 1], [false, 66, 2], [true, 44, 1],
];

/** Placeholder bubbles while the messages of a chat load. */
export const MessageListSkeleton = (props: { count?: number }) => (
  <Busy class="sk-messages">
    <For each={BUBBLES.slice(0, props.count ?? BUBBLES.length)}>
      {([mine, width, lines]) => (
        <div class={'sk-bubble-row' + (mine ? ' mine' : '')}>
          <div class="sk-bubble" style={{ 'width': width + '%' }}>
            <For each={range(lines)}>
              {(l) => <Skeleton width={l === lines - 1 && lines > 1 ? '60%' : '100%'} height={12} />}
            </For>
          </div>
        </div>
      )}
    </For>
  </Busy>
);

/** Simple list rows (contacts, accounts, chats in a dialog). */
export const RowsSkeleton = (props: { rows?: number; avatar?: boolean }) => (
  <Busy class="sk-rows">
    <For each={range(props.rows ?? 5)}>
      {(i) => (
        <div class="sk-row">
          <Show when={props.avatar ?? true}><Skeleton width={36} height={36} radius="50%" /></Show>
          <div class="sk-row-lines">
            <Skeleton width={NAME_WIDTHS[i % NAME_WIDTHS.length] + '%'} height={13} />
            <Skeleton width={TEXT_WIDTHS[i % TEXT_WIDTHS.length] / 1.6 + '%'} height={10} />
          </div>
        </div>
      )}
    </For>
  </Busy>
);
