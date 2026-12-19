import { providerOf } from '../transport/providerRegistry';
import { providerRawChatId } from '../transport/providers';
import { contactPhone } from '../utils/phoneFormat';
import type { ExtensionContext } from './types';

/** The context an extension sees for a chat of an account. */
type ContextChat = { id: number; title: string; chatType?: string; phone?: string };

export function chatContext(accountId: string, chat: ContextChat): ExtensionContext {
  const rawChatId = providerRawChatId(accountId, chat.id);
  return Object.freeze({
    accountId,
    channel: providerOf(accountId) ?? 'telegram',
    chatId: chat.id,
    chatType: chat.chatType,
    title: chat.title,
    rawChatId,
    phone: contactPhone(rawChatId, chat.title, chat.chatType, chat.phone),
  });
}

const cache = new WeakMap<object, ExtensionContext>();

/**
 * chatContext for a list row: reused while the chat object, its account and what the context is
 * built from stay the same, so a re-render of many rows builds almost nothing.
 */
export function cachedChatContext(accountId: string, chat: ContextChat): ExtensionContext {
  const hit = cache.get(chat);
  if (hit && hit.accountId === accountId && hit.chatId === chat.id && hit.title === chat.title
    && hit.chatType === chat.chatType && hit.rawChatId === providerRawChatId(accountId, chat.id)
    && hit.phone === contactPhone(hit.rawChatId, chat.title, chat.chatType, chat.phone)) return hit;
  const ctx = chatContext(accountId, chat);
  cache.set(chat, ctx);
  return ctx;
}

/** Two contexts that would show the same thing: no update needed. */
export function sameContext(a: ExtensionContext, b: ExtensionContext): boolean {
  return a.accountId === b.accountId && a.channel === b.channel && a.chatId === b.chatId && a.chatType === b.chatType
    && a.title === b.title && a.rawChatId === b.rawChatId && a.phone === b.phone;
}
