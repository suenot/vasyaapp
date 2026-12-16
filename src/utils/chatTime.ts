/** Time of the last message in the chat list, as messengers show it: clock today, "Yesterday", weekday this week, else the date. */
export function formatChatTime(unixSec: number, locale: string, yesterday: string, now: Date = new Date()): string {
  if (!unixSec || unixSec <= 0) return '';
  const d = new Date(unixSec * 1000);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days <= 0) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return yesterday;
  if (days < 7) return d.toLocaleDateString(locale, { weekday: 'long' });
  return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
}

/** Icon and translation key for each attachment kind the engines report. */
export const MEDIA_KINDS: Record<string, { icon: string; key: string }> = {
  photo: { icon: '🖼️', key: 'media_photo' },
  video: { icon: '🎬', key: 'media_video' },
  voice: { icon: '🎤', key: 'media_voice' },
  audio: { icon: '🎵', key: 'media_audio' },
  document: { icon: '📄', key: 'media_file' },
  sticker: { icon: '🪧', key: 'media_sticker' },
  videonote: { icon: '🎥', key: 'media_videonote' },
  video_note: { icon: '🎥', key: 'media_videonote' },
  animation: { icon: '🎞️', key: 'media_gif' },
};

/** What the chat list shows for a message: its text, or a translated label for a bare attachment. */
export function previewOf(text: string | null | undefined, mediaKind: string | null | undefined, label: (key: string) => string): string | undefined {
  const t = text?.trim();
  if (t && t !== '[media]') return t;
  if (mediaKind !== undefined && mediaKind !== null) {
    const kind = MEDIA_KINDS[mediaKind] ?? { icon: '📎', key: 'media_generic' };
    return `${kind.icon} ${label(kind.key)}`;
  }
  if (t === '[media]') return `📎 ${label('media_generic')}`;
  return undefined;
}
