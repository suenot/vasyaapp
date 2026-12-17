import type { Chat } from '../types/telegram';
import type { MessageBase } from '../store/messagesStore';

/** One row change of the server's change feed (vasya-server `sync` / `changes`). */
export interface SyncChange {
  seq: number;
  accountId: string;
  entity: 'chat' | 'message';
  op: 'upsert' | 'delete';
  chatId: number;
  messageId: number | null;
  /** The row in its REST shape (Chat camelCase, Message snake_case); null for a delete. */
  data: unknown;
}

export interface SyncPage {
  changes: SyncChange[];
  seq: number;
  hasMore: boolean;
  resetRequired: boolean;
  epoch: string;
}

/** Where the local copy stands in the feed. The epoch is opaque: compare it only for equality. */
export interface Cursor {
  seq: number;
  epoch: string | null;
}

/** A chat as the server stores it, with the fields it sorts by. */
export type SyncedChat = Chat & { pinned?: number; lastMessageId?: number };

/** What changed in one chat's messages within a page, in feed order. */
export interface MessageDelta {
  accountId: string;
  /** 0: a delete whose chat Telegram did not say; applies to every non-channel chat. */
  chatId: number;
  upserts: MessageBase[];
  deletes: number[];
}

export type ChatMaps = Map<string, Map<number, SyncedChat>>;

/** The server's list order: pinned chats by pin order, then the newest last message first. */
export function compareChats(a: SyncedChat, b: SyncedChat): number {
  const pa = a.pinned ?? 0;
  const pb = b.pinned ?? 0;
  if ((pa === 0) !== (pb === 0)) return pa === 0 ? 1 : -1;
  if (pa !== pb) return pa - pb;
  const da = a.lastMessageDate ?? 0;
  const db = b.lastMessageDate ?? 0;
  if (da !== db) return db - da;
  return b.id - a.id;
}

export function isChannelIn(chats: ChatMaps, accountId: string, chatId: number): boolean {
  return chats.get(accountId)?.get(chatId)?.chatType === 'channel';
}

/**
 * Apply a page to the in-memory chats. Returns the accounts whose chat list
 * changed and the message changes grouped per chat (newest state of each id).
 */
export function applyPage(chats: ChatMaps, changes: SyncChange[]): { accounts: Set<string>; messages: MessageDelta[] } {
  const accounts = new Set<string>();
  const deltas = new Map<string, { accountId: string; chatId: number; upserts: Map<number, MessageBase>; deletes: Set<number> }>();
  const deltaOf = (accountId: string, chatId: number) => {
    const key = `${accountId}:${chatId}`;
    let d = deltas.get(key);
    if (!d) {
      d = { accountId, chatId, upserts: new Map(), deletes: new Set() };
      deltas.set(key, d);
    }
    return d;
  };
  for (const ch of changes) {
    if (ch.entity === 'chat') {
      let map = chats.get(ch.accountId);
      if (!map) {
        map = new Map();
        chats.set(ch.accountId, map);
      }
      if (ch.op === 'upsert' && ch.data && typeof ch.data === 'object') {
        map.set(ch.chatId, ch.data as SyncedChat);
      } else {
        map.delete(ch.chatId);
      }
      accounts.add(ch.accountId);
      continue;
    }
    const id = ch.messageId;
    if (id == null) continue;
    const d = deltaOf(ch.accountId, ch.chatId);
    if (ch.op === 'upsert' && ch.data && typeof ch.data === 'object') {
      d.deletes.delete(id);
      d.upserts.set(id, ch.data as MessageBase);
    } else {
      d.upserts.delete(id);
      d.deletes.add(id);
    }
  }
  const messages: MessageDelta[] = [];
  for (const d of deltas.values()) {
    if (d.upserts.size === 0 && d.deletes.size === 0) continue;
    messages.push({ accountId: d.accountId, chatId: d.chatId, upserts: [...d.upserts.values()], deletes: [...d.deletes] });
  }
  return { accounts, messages };
}

/**
 * Lay the feed's chats over the list on screen. The feed decides membership,
 * order and server fields; fields only the client knows (attachment label,
 * author and direction of the last message, a downloaded avatar) are kept
 * while the last message is the same one. The open chat never shows a
 * counter the user is reading away.
 */
export function mergeChats(feed: SyncedChat[], shown: Chat[], openChatId: number | null): Chat[] {
  const prev = new Map(shown.map((c) => [c.id, c]));
  return feed.map((c) => {
    const p = prev.get(c.id);
    if (!p) return c;
    const sameLast = (p.lastMessageDate ?? 0) === (c.lastMessageDate ?? 0);
    const next: Chat = { ...c, avatarPath: c.avatarPath ?? p.avatarPath };
    if (sameLast) {
      next.lastMessageMedia = p.lastMessageMedia;
      next.lastMessageOutgoing = p.lastMessageOutgoing;
      next.lastMessageSender = p.lastMessageSender;
      if (!c.lastMessage && p.lastMessage) next.lastMessage = p.lastMessage;
    }
    if (c.id === openChatId) next.unreadCount = Math.min(c.unreadCount, p.unreadCount);
    // An unchanged chat keeps its object, so its row is not redrawn.
    return sameFields(next, p) ? p : next;
  });
}

/** Same values field by field; a missing field equals an undefined one. */
function sameFields(a: Chat, b: Chat): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Chat>;
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}
