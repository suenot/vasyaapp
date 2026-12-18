// Chat labels from extensions: how a chat is named on screen. No Solid here: store.ts adds the
// signals, the tests drive it directly.
import { defaultWarn, type WarnFn } from './loader';
import type { ChatLabel, ExtensionContext, LoadedExtension } from './types';

/** Extensions whose resolve already threw: warned once, not on every row. */
const warned = new WeakSet<LoadedExtension>();

/** A label the client can show, or null: a non-empty title, optional text fields trimmed. */
function cleanLabel(value: unknown): ChatLabel | null {
  if (!value || typeof value !== 'object') return null;
  const { title, subtitle, phone } = value as Record<string, unknown>;
  if (typeof title !== 'string' || !title.trim()) return null;
  const label: { title: string; subtitle?: string; phone?: string } = { title: title.trim() };
  if (typeof subtitle === 'string' && subtitle.trim()) label.subtitle = subtitle.trim();
  if (typeof phone === 'string' && /\d/.test(phone)) label.phone = phone.trim();
  return label;
}

/**
 * The label of a chat: the first extension (in manifest order) whose titles.resolve returns one.
 * Only one-to-one chats reach the extensions; a resolve that throws counts as null.
 */
export function resolveChatLabel(exts: readonly LoadedExtension[], ctx: ExtensionContext, warn: WarnFn = defaultWarn): ChatLabel | null {
  if (ctx.chatType !== 'user') return null;
  for (const ext of exts) {
    const titles = ext.titles;
    if (!titles) continue;
    let label: ChatLabel | null;
    try {
      label = cleanLabel(titles.resolve(ctx));
    } catch (error) {
      if (!warned.has(ext)) {
        warned.add(ext);
        warn(`[extensions] ${ext.name} titles.resolve failed`, error);
      }
      continue;
    }
    if (label) return label;
  }
  return null;
}

/** Subscribes to every extension's titles.subscribe; onChange runs when any of them reports new data. */
export function watchTitles(exts: readonly LoadedExtension[], onChange: () => void, warn: WarnFn = defaultWarn): () => void {
  const stops: (() => void)[] = [];
  for (const ext of exts) {
    const titles = ext.titles;
    if (!titles || typeof titles.subscribe !== 'function') continue;
    try {
      const stop = titles.subscribe(() => onChange());
      if (typeof stop === 'function') stops.push(stop);
    } catch (error) {
      warn(`[extensions] ${ext.name} titles.subscribe failed`, error);
    }
  }
  return () => {
    for (const stop of stops.splice(0)) {
      try {
        stop();
      } catch (error) {
        warn('[extensions] titles unsubscribe failed', error);
      }
    }
  };
}

/** Two labels that look the same on screen. */
export function sameLabel(a: ChatLabel | null, b: ChatLabel | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.title === b.title && a.subtitle === b.subtitle && a.phone === b.phone;
}
