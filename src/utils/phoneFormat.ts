// How a contact's phone number is shown: in full by default, masked when the viewer hides numbers.
import { peerPhone } from './peerLanguage';

const BARE_NUMBER = /^\d{7,15}$/;

const KNOWN_PHONE = /^\+?\d{5,15}$/;

/**
 * The phone number a chat names. `known` is the number the server keeps for a chat keyed by a hidden @lid id
 * (named contacts too); it wins. WhatsApp chats we started (or that the personal sidecar lists) carry the bare
 * number as the provider's chat id ("37494315050"); otherwise the number a title or a WhatsApp number id gives.
 * A hidden @lid chat the server has no number for has none.
 */
export function contactPhone(rawChatId: string | null, title: string, chatType: string | undefined, known?: string | null): string | null {
  if (chatType && chatType !== 'user') return null;
  if (known && KNOWN_PHONE.test(known)) return known;
  if (rawChatId && BARE_NUMBER.test(rawChatId)) return rawChatId;
  return peerPhone(rawChatId, title, chatType);
}

/** The number as the owner reads it: a plus and the digits. Anything that is not a digit is dropped. */
export function displayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits ? '+' + digits : '';
}

/** The hidden form: every digit but the last two becomes a dot, so two contacts stay apart at a glance. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return '+' + '•'.repeat(Math.max(digits.length - 2, 0)) + digits.slice(-2);
}
