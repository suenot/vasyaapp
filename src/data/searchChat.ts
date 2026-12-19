import type { Chat, GlobalMessageResult, GlobalSearchResult } from '../types/telegram';

/** A chat opened from search that the dialog list does not hold (yet), kept per account. */
export interface FoundChat {
  accountId: string;
  chat: Chat;
}

/** A global search hit as a chat, so it can open and take the chat menu before it is a dialog. */
export function chatFromGlobalResult(result: GlobalSearchResult): Chat {
  return {
    id: result.id,
    title: result.title,
    username: result.username,
    unreadCount: 0,
    chatType: result.resultType,
  };
}

/**
 * The chat of a message hit. The hit carries no chat type: Telegram ids of users are
 * positive, of groups and channels negative.
 */
export function chatFromMessageResult(result: GlobalMessageResult): Chat {
  return {
    id: result.chatId,
    title: result.chatTitle,
    unreadCount: 0,
    chatType: result.chatId > 0 ? 'user' : 'group',
  };
}

/** The chat for an id: the dialog list first, then the chat opened from search on the same account. */
export function resolveChat(
  chats: readonly Chat[],
  id: number | null | undefined,
  found: FoundChat | null,
  accountId: string | undefined,
): Chat | null {
  if (id == null) return null;
  const listed = chats.find((c) => c.id === id);
  if (listed) return listed;
  if (found && found.accountId === accountId && found.chat.id === id) return found.chat;
  return null;
}
