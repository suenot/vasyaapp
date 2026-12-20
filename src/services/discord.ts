import type { TranslationKey } from '../i18n/locales/en';
import type { DiscordReason } from './messengerApi';

/** The line shown for a bot's gateway state, from what the engine reports. */
export function gatewayStatusKey(gateway: string): TranslationKey {
  if (gateway === 'ready') return 'discord_status_ready';
  // 4014: Discord refuses the connection until Message Content Intent is on for the bot.
  if (gateway === 'closed 4014') return 'discord_status_intent';
  // 4004: the token is no longer valid.
  if (gateway === 'closed 4004') return 'discord_status_token';
  return 'discord_status_off';
}

/** A state the person has to act on, as opposed to one that fixes itself. */
export const gatewayNeedsAction = (gateway: string): boolean => gateway === 'closed 4014' || gateway === 'closed 4004';

const REASONS: Record<DiscordReason, TranslationKey> = {
  dm: 'discord_reason_dm',
  mention: 'discord_reason_mention',
  reply: 'discord_reason_reply',
  question: 'discord_reason_question',
};
export const reasonKey = (reason: DiscordReason): TranslationKey => REASONS[reason] ?? 'discord_reason_question';

/** The channel ids to watch after one is switched on or off. */
export function toggleWatched(watch: readonly string[], channel: string, on: boolean): string[] {
  const rest = watch.filter((id) => id !== channel);
  return on ? [...rest, channel] : rest;
}
