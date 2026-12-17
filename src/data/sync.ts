import { createStore } from 'solid-js';
import { getServerConfig, getTransportMode } from '../transport';
import type { MessageBase } from '../store/messagesStore';
import { openSyncCache, type SyncCache } from './cache';
import { subscribeWs, wsUrl } from './gqlws';
import {
  applyPage,
  compareChats,
  isChannelIn,
  type ChatMaps,
  type Cursor,
  type MessageDelta,
  type SyncPage,
  type SyncedChat,
} from './model';

/**
 * Local-first sync with vasya-server: the chats and recent messages of every
 * account live in IndexedDB, show at once on start, and follow the server's
 * change feed (`subscription changes(since, epoch)`) from the last cursor,
 * so a reconnect never reloads a full list.
 */

const CHANGES = `subscription Changes($since: Int!, $epoch: String) {
  changes(since: $since, epoch: $epoch) {
    changes { seq accountId entity op chatId messageId data }
    seq hasMore resetRequired epoch
  }
}`;

export type SyncStatus = 'off' | 'connecting' | 'catching-up' | 'live' | 'offline';

const [state, setState] = createStore<{ status: SyncStatus; rev: Record<string, number> }>({
  status: 'off',
  rev: {},
});

const chats: ChatMaps = new Map();
const sortedCache = new Map<string, SyncedChat[]>();
const listeners = new Set<(delta: MessageDelta) => void>();
let cache: SyncCache | null = null;
let stopCurrent: (() => void) | null = null;

export const syncStatus = (): SyncStatus => state.status;

const setStatus = (status: SyncStatus) =>
  setState((s) => {
    s.status = status;
  });

const bump = (accounts: Iterable<string>) => {
  const list = [...accounts];
  if (list.length === 0) return;
  for (const a of list) sortedCache.delete(a);
  setState((s) => {
    for (const a of list) s.rev[a] = (s.rev[a] ?? 0) + 1;
  });
};

/** The account's chats in list order from the local copy (reactive), or undefined while it has none. */
export function syncedChats(accountId: string): SyncedChat[] | undefined {
  void state.rev[accountId];
  const map = chats.get(accountId);
  if (!map || map.size === 0) return undefined;
  let list = sortedCache.get(accountId);
  if (!list) {
    list = [...map.values()].sort(compareChats);
    sortedCache.set(accountId, list);
  }
  return list;
}

export function isChannel(accountId: string, chatId: number): boolean {
  return isChannelIn(chats, accountId, chatId);
}

/** Message changes from the feed, one call per chat and page. */
export function onSyncedMessages(listener: (delta: MessageDelta) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The newest stored messages of a chat, oldest first; empty without a local copy. */
export async function cachedMessages(accountId: string, chatId: number, limit: number): Promise<MessageBase[]> {
  if (!cache) return [];
  try {
    return await cache.messages(accountId, chatId, limit);
  } catch {
    return [];
  }
}

/** Drop an account from the local copy, in memory and in IndexedDB: it was signed out on this device. */
export async function forgetSyncedAccount(accountId: string): Promise<void> {
  if (chats.delete(accountId)) bump([accountId]);
  if (cache) return cache.forget(accountId);
  const cfg = getServerConfig();
  if (getTransportMode() !== 'remote' || !cfg || typeof indexedDB === 'undefined') return;
  const copy = await openSyncCache(syncDbName(cfg.baseUrl));
  try {
    await copy.forget(accountId);
  } finally {
    copy.close();
  }
}

export function syncDbName(baseUrl: string): string {
  return `vasya-sync:${baseUrl}`;
}

/** Start syncing with the configured server (remote mode only). Returns the stop function. */
export function startSync(): () => void {
  if (stopCurrent) return stopCurrent;
  const cfg = getServerConfig();
  if (
    getTransportMode() !== 'remote' ||
    !cfg ||
    typeof indexedDB === 'undefined' ||
    typeof WebSocket === 'undefined'
  ) {
    return () => {};
  }

  let stopped = false;
  let generation = 0;
  let unsubscribe: (() => void) | null = null;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cursor: Cursor = { seq: 0, epoch: null };
  let chain: Promise<void> = Promise.resolve();

  const connect = () => {
    if (stopped) return;
    const gen = ++generation;
    if (state.status !== 'live') setStatus('connecting');
    unsubscribe = subscribeWs<{ changes: SyncPage }>(
      wsUrl(cfg.baseUrl),
      cfg.token,
      CHANGES,
      { since: cursor.seq, epoch: cursor.epoch },
      {
        next: (data) => {
          chain = chain
            .then(() => handle(gen, data.changes))
            .catch((err) => console.warn('[sync] applying a page failed:', err));
        },
        error: (err) => {
          if (gen === generation) retryLater(err);
        },
        complete: () => {
          if (gen === generation) retryLater(null);
        },
      },
    );
  };

  const handle = async (gen: number, page: SyncPage) => {
    if (stopped || gen !== generation || !page) return;
    retry = 0;
    if (page.resetRequired) {
      // The server cannot continue this cursor: drop the copy and take its baseline.
      unsubscribe?.();
      unsubscribe = null;
      generation += 1;
      cursor = { seq: 0, epoch: page.epoch };
      const touched = [...chats.keys()];
      chats.clear();
      await cache?.clear(cursor).catch((err) => console.warn('[sync] clearing the cache failed:', err));
      bump(touched);
      connect();
      return;
    }
    const { accounts, messages } = applyPage(chats, page.changes);
    cursor = { seq: page.seq, epoch: page.epoch };
    if (cache) {
      await cache
        .apply(page.changes, cursor, isChannel)
        .catch((err) => console.warn('[sync] storing a page failed:', err));
    }
    bump(accounts);
    for (const delta of messages) {
      for (const listener of listeners) listener(delta);
    }
    setStatus(page.hasMore ? 'catching-up' : 'live');
  };

  const retryLater = (err: unknown) => {
    if (stopped) return;
    unsubscribe = null;
    if (err) console.warn('[sync] feed interrupted:', err instanceof Error ? err.message : err);
    setStatus('offline');
    const delay = Math.min(30_000, 1000 * 2 ** retry);
    retry += 1;
    clearTimeout(timer);
    timer = setTimeout(connect, delay);
  };

  // Back online or back to the window: do not wait for the backoff.
  const wake = () => {
    if (stopped || state.status !== 'offline') return;
    clearTimeout(timer);
    retry = 0;
    connect();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') wake();
  };
  window.addEventListener('online', wake);
  document.addEventListener('visibilitychange', onVisible);

  void (async () => {
    try {
      cache = await openSyncCache(syncDbName(cfg.baseUrl));
      const saved = await cache.load();
      if (stopped) return;
      cursor = saved.cursor;
      for (const { accountId, chat } of saved.chats) {
        let map = chats.get(accountId);
        if (!map) {
          map = new Map();
          chats.set(accountId, map);
        }
        map.set(chat.id, chat);
      }
      bump(chats.keys());
    } catch (err) {
      console.warn('[sync] no local copy, syncing from the start:', err);
      cache = null;
    }
    connect();
  })();

  stopCurrent = () => {
    stopped = true;
    generation += 1;
    unsubscribe?.();
    unsubscribe = null;
    clearTimeout(timer);
    window.removeEventListener('online', wake);
    document.removeEventListener('visibilitychange', onVisible);
    cache?.close();
    cache = null;
    stopCurrent = null;
    setStatus('off');
  };
  return stopCurrent;
}
