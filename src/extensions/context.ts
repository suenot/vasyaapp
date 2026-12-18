import { providerOf } from '../transport/providerRegistry';
import { providerRawChatId } from '../transport/providers';
import { contactPhone } from '../utils/phoneFormat';
import type { ExtensionContext } from './types';

/** The context an extension sees for a chat of an account. */
export function chatContext(accountId: string, chat: { id: number; title: string; chatType?: string }): ExtensionContext {
  const rawChatId = providerRawChatId(accountId, chat.id);
  return Object.freeze({
    accountId,
    channel: providerOf(accountId) ?? 'telegram',
    chatId: chat.id,
    chatType: chat.chatType,
    title: chat.title,
    rawChatId,
    phone: contactPhone(rawChatId, chat.title, chat.chatType),
  });
}

/** Two contexts that would show the same thing: no update needed. */
export function sameContext(a: ExtensionContext, b: ExtensionContext): boolean {
  return a.accountId === b.accountId && a.channel === b.channel && a.chatId === b.chatId && a.chatType === b.chatType
    && a.title === b.title && a.rawChatId === b.rawChatId && a.phone === b.phone;
}
