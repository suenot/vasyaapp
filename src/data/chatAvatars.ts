import { createEffect, createSignal, type Accessor } from 'solid-js';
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
});

/** Only Telegram accounts over HTTP get their pictures on request. */
function loadsOnDemand(accountId: string | undefined): accountId is string {
  return !!accountId && getTransportMode() === 'remote' && !providerOf(accountId);
}

/** A picture the chat already has, or one loaded before; never starts a load (for long unvirtualized lists). */
export function cachedChatAvatar(accountId: string | undefined, chat: Chat): string | undefined {
  if (chat.avatarPath) return convertFileSrc(chat.avatarPath);
  return loadsOnDemand(accountId) ? loader.peek(accountId, chat.id) : undefined;
}

/** The chat's picture for an image src; loads it while the component that shows it is mounted. */
export function useChatAvatar(accountId: Accessor<string | undefined>, chat: Accessor<Chat>): Accessor<string | undefined> {
  const [src, setSrc] = createSignal<string | undefined>(() => cachedChatAvatar(accountId(), chat()));
  createEffect(
    () => [accountId(), chat().id, chat().avatarPath] as const,
    ([acc, id, path]) => {
      if (path || !loadsOnDemand(acc) || loader.peek(acc, id)) return;
      let current = true;
      void loader.request(acc, id).then((url) => {
        if (current && url) setSrc(url);
      });
      return () => {
        current = false;
      };
    },
  );
  return src;
}
