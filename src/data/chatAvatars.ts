import { createEffect, createSignal, onCleanup, type Accessor } from 'solid-js';
import { convertFileSrc, getTransport, getTransportMode } from '../transport';
import { providerOf } from '../transport/providerRegistry';
import type { Chat } from '../types/telegram';
import { createAvatarLoader } from './avatarLoader';

/**
 * Telegram chat pictures in the web version. vasya-server lists chats without them and serves
 * each one at /chats/{id}/photo; the desktop app and the WhatsApp route fill avatarPath themselves.
 */
const loader = createAvatarLoader({
  load: (accountId, chatId) => getTransport().call<string | null>('get_chat_photo', { accountId, chatId }),
  onForget: (url) => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  },
});

/** Only Telegram accounts over HTTP get their pictures on request. */
function loadsOnDemand(accountId: string | undefined): accountId is string {
  return !!accountId && getTransportMode() === 'remote' && !providerOf(accountId);
}

/** Drops the pictures of a removed account. */
export function forgetChatAvatars(accountId: string): void {
  loader.forget(accountId);
}

/** A picture the chat already has, or one loaded before; never starts a load. */
export function cachedChatAvatar(accountId: string | undefined, chat: Chat): string | undefined {
  if (chat.avatarPath) return convertFileSrc(chat.avatarPath);
  return loadsOnDemand(accountId) ? loader.peek(accountId, chat.id) : undefined;
}

// One observer for every picture on the page: a row asks for its picture only near the viewport.
const watchers = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;
function watchVisibility(el: Element, onChange: (visible: boolean) => void): () => void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) watchers.get(entry.target)?.(entry.isIntersecting);
    },
    { rootMargin: '300px 0px' },
  );
  watchers.set(el, onChange);
  observer.observe(el);
  return () => {
    watchers.delete(el);
    observer?.unobserve(el);
  };
}

export interface ChatAvatar {
  /** Image src, or undefined for the letter placeholder. */
  src: Accessor<string | undefined>;
  /** With `whenVisible`, put on the element that shows the picture: it loads only near the viewport. */
  ref: (el: HTMLElement) => void;
}

/**
 * The chat's picture, loaded while the component that shows it is mounted. `whenVisible` waits
 * until its `ref` element is near the viewport, for rows of long lists; a row that leaves before
 * its turn in the queue is dropped from it.
 */
export function useChatAvatar(
  accountId: Accessor<string | undefined>,
  chat: Accessor<Chat>,
  options?: { whenVisible?: boolean },
): ChatAvatar {
  const lazy = options?.whenVisible === true && typeof IntersectionObserver !== 'undefined';
  const [src, setSrc] = createSignal<string | undefined>(() => cachedChatAvatar(accountId(), chat()));
  const [visible, setVisible] = createSignal(!lazy);
  // Bumped to ask again after a failed load (the server not ready, a 429), when the wait is over.
  const [attempt, setAttempt] = createSignal(0);
  let unwatch: (() => void) | undefined;
  onCleanup(() => unwatch?.());
  const ref = (el: HTMLElement) => {
    if (!lazy) return;
    unwatch?.();
    unwatch = watchVisibility(el, setVisible);
  };
  createEffect(
    () => [accountId(), chat().id, chat().avatarPath, visible(), attempt()] as const,
    ([acc, id, path, near]) => {
      if (path || !loadsOnDemand(acc)) return;
      // Loaded meanwhile (by another view, or after this row left the screen): show it.
      const hit = loader.peek(acc, id);
      if (hit) {
        setSrc(hit);
        return;
      }
      if (!near) return;
      const ctl = new AbortController();
      let retry: ReturnType<typeof setTimeout> | undefined;
      void loader.request(acc, id, ctl.signal).then((url) => {
        if (ctl.signal.aborted) return;
        if (url) {
          setSrc(url);
          return;
        }
        const wait = loader.retryDelay(acc, id);
        if (wait !== undefined) retry = setTimeout(() => setAttempt((n) => n + 1), wait + 50);
      });
      return () => {
        ctl.abort();
        clearTimeout(retry);
      };
    },
  );
  return { src, ref };
}
