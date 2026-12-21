// The language of the person on the other side of a chat, guessed from the country calling code of their
// phone number. A guess for the translate menu, not a fact: the menu names the language, the person picks.
import { providerRawChatId } from '../transport/providers';

/** Country calling code (E.164, no +) -> the language most people there write in. Calling codes are prefix-free. */
const CALLING_CODE_LANGUAGE: Record<string, string> = {
  '1': 'en', '7': 'ru', '20': 'ar', '27': 'en', '30': 'el', '31': 'nl', '32': 'nl', '33': 'fr', '34': 'es', '36': 'hu',
  '39': 'it', '40': 'ro', '41': 'de', '43': 'de', '44': 'en', '45': 'da', '46': 'sv', '47': 'nb', '48': 'pl', '49': 'de',
  '51': 'es', '52': 'es', '53': 'es', '54': 'es', '55': 'pt', '56': 'es', '57': 'es', '58': 'es', '60': 'ms', '61': 'en',
  '62': 'id', '63': 'tl', '64': 'en', '65': 'en', '66': 'th', '81': 'ja', '82': 'ko', '84': 'vi', '86': 'zh', '90': 'tr',
  '91': 'hi', '92': 'ur', '93': 'fa', '94': 'si', '95': 'my', '98': 'fa',
  '212': 'ar', '213': 'ar', '216': 'ar', '218': 'ar', '234': 'en', '249': 'ar', '351': 'pt', '353': 'en', '354': 'is',
  '355': 'sq', '356': 'mt', '357': 'el', '358': 'fi', '359': 'bg', '370': 'lt', '371': 'lv', '372': 'et', '373': 'ro',
  '374': 'hy', '375': 'be', '380': 'uk', '381': 'sr', '382': 'sr', '385': 'hr', '386': 'sl', '387': 'bs', '389': 'mk',
  '420': 'cs', '421': 'sk', '423': 'de', '852': 'zh', '853': 'zh', '855': 'km', '856': 'lo', '880': 'bn', '886': 'zh',
  '961': 'ar', '962': 'ar', '963': 'ar', '964': 'ar', '965': 'ar', '966': 'ar', '967': 'ar', '968': 'ar', '970': 'ar',
  '971': 'ar', '972': 'he', '973': 'ar', '974': 'ar', '976': 'mn', '977': 'ne', '992': 'tg', '993': 'tk', '994': 'az',
  '995': 'ka', '996': 'ky', '998': 'uz',
};

/** The language for a phone number given as digits (an optional + and separators are ignored), or null. */
export function phoneLanguage(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 7) return null;
  for (const len of [3, 2, 1]) {
    const language = CALLING_CODE_LANGUAGE[digits.slice(0, len)];
    if (language) return language;
  }
  return null;
}

const PHONE_JID = /^(\d{7,15})(?::\d+)?@(?:s\.whatsapp\.net|c\.us)$/;
const PHONE_TITLE = /^\+\d[\d\s().-]{5,}$/;
/**
 * A number written inside a title ("Cargo Kyiv | +380 44 000 0000"): a plus and digits with single separators; only
 * the area code may stand in brackets, so a year after the number ("... (2026)") stays out.
 */
const PHONE_IN_TITLE = /\+\d{1,3}(?:[\s.-]?\(\d{1,4}\))?(?:[\s.-]?\d)*/;

/**
 * The phone number a chat names: a WhatsApp number id, a title that is the number, or (for a group or a
 * business chat) a number written inside the title. A hidden WhatsApp @lid id carries no number, so such a chat
 * has none here unless its title names one.
 */
export function peerPhone(rawChatId: string | null, title: string, chatType: string | undefined): string | null {
  const isChat = !chatType || chatType === 'user';
  const jid = isChat && rawChatId ? PHONE_JID.exec(rawChatId) : null;
  if (jid) return jid[1]!;
  const name = title.trim();
  // The chat with myself is titled with my own number: no other side.
  if (/\(You\)$/.test(name)) return null;
  if (isChat && PHONE_TITLE.test(name)) return name;
  const written = PHONE_IN_TITLE.exec(name)?.[0];
  const digits = written?.replace(/\D/g, '').length ?? 0;
  return written && digits >= 7 && digits <= 15 ? written : null;
}

export function peerLanguage(accountId: string, chatId: number, title: string, chatType: string | undefined): string | null {
  return phoneLanguage(peerPhone(providerRawChatId(accountId, chatId), title, chatType));
}

export type TargetKind = 'ui' | 'en' | 'peer';
export interface TranslationTarget { code: string; kind: TargetKind }

/** The three languages offered for a message or an outgoing text: the app's, English, the contact's. Each language once. */
export function translationTargets(ui: string, peer: string | null): TranslationTarget[] {
  const targets: TranslationTarget[] = [{ code: ui, kind: 'ui' }];
  if (ui !== 'en') targets.push({ code: 'en', kind: 'en' });
  if (peer && peer !== ui && peer !== 'en') targets.push({ code: peer, kind: 'peer' });
  return targets;
}
