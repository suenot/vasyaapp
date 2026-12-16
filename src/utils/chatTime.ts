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

const MEDIA_PREVIEW: Record<string, string> = {
  photo: '🖼️ Photo', video: '🎬 Video', voice: '🎤 Voice message', audio: '🎵 Audio',
  document: '📄 File', sticker: '🪧 Sticker', videonote: '🎥 Video message',
};

/** What the chat list shows for a message: its text, or a label for a bare attachment. */
export function previewOf(text: string | null | undefined, mediaKind?: string | null): string | undefined {
  const t = text?.trim();
  if (t && t !== '[media]') return t;
  if (mediaKind !== undefined && mediaKind !== null) return MEDIA_PREVIEW[mediaKind] ?? '📎 File';
  return t || undefined;
}
