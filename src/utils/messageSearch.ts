// In-chat search over the messages this device already has. The server search
// covers the whole history but only for a connected Telegram account; the local
// copy also answers for WhatsApp and email chats and for an account whose
// Telegram client is offline, and it answers at once.

interface Searchable {
  id: number;
  date: number;
  text?: string;
}

/** Lower case with е and ё folded together, so "срочно" finds "Срочно" and "еще" finds "ещё". */
export function foldForSearch(text: string): string {
  return text.toLocaleLowerCase().replace(/ё/g, 'е');
}

/** Messages whose text holds every word of the query, newest first, each id once. */
export function matchMessages<T extends Searchable>(messages: Iterable<T>, query: string): T[] {
  const words = foldForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const byId = new Map<number, T>();
  for (const m of messages) {
    if (!m.text || byId.has(m.id)) continue;
    const text = foldForSearch(m.text);
    if (words.every((w) => text.includes(w))) byId.set(m.id, m);
  }
  return [...byId.values()].sort(newestFirst);
}

/** Server hits and local hits as one list, newest first, each id once (the server row wins). */
export function mergeSearchHits<T extends { id: number; date: number }>(server: readonly T[], local: readonly T[]): T[] {
  const byId = new Map<number, T>();
  for (const m of local) byId.set(m.id, m);
  for (const m of server) byId.set(m.id, m);
  return [...byId.values()].sort(newestFirst);
}

function newestFirst(a: { id: number; date: number }, b: { id: number; date: number }): number {
  return b.date - a.date || b.id - a.id;
}
