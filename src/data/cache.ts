import type { MessageBase } from '../store/messagesStore';
import type { Cursor, SyncChange, SyncedChat } from './model';

/** Messages kept per chat; older ones are fetched from the server when scrolled to. */
export const MESSAGES_PER_CHAT = 200;

const VERSION = 1;
const CHATS = 'chats';
const MESSAGES = 'messages';
const META = 'meta';

interface ChatRecord { a: string; c: number; data: SyncedChat }
interface MessageRecord { a: string; c: number; id: number; data: MessageBase }

/** The local copy of the change feed: chats, recent messages and the cursor, in IndexedDB. */
export interface SyncCache {
  load(): Promise<{ cursor: Cursor; chats: Array<{ accountId: string; chat: SyncedChat }> }>;
  /** Write a page and its cursor in one transaction. */
  apply(changes: SyncChange[], cursor: Cursor, isChannel: (accountId: string, chatId: number) => boolean): Promise<void>;
  /** The newest `limit` messages of a chat, oldest first. */
  messages(accountId: string, chatId: number, limit: number): Promise<MessageBase[]>;
  /** Drop one account's chats and messages: it was signed out on this device. */
  forget(accountId: string): Promise<void>;
  /** Drop everything and start over at `cursor`. */
  clear(cursor: Cursor): Promise<void>;
  close(): void;
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });

const result = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const chatRange = (a: string, c: number) => IDBKeyRange.bound([a, c, -Infinity], [a, c, Infinity]);

export async function openSyncCache(name: string, idb: IDBFactory = indexedDB): Promise<SyncCache> {
  const req = idb.open(name, VERSION);
  req.onupgradeneeded = () => {
    const db = req.result;
    for (const store of [...db.objectStoreNames]) db.deleteObjectStore(store);
    db.createObjectStore(CHATS, { keyPath: ['a', 'c'] });
    db.createObjectStore(MESSAGES, { keyPath: ['a', 'c', 'id'] }).createIndex('byId', ['a', 'id']);
    db.createObjectStore(META);
  };
  const db = await result(req);
  // Another tab upgrading the schema: let it, this copy reopens on the next start.
  db.onversionchange = () => db.close();

  return {
    async load() {
      const tx = db.transaction([CHATS, META], 'readonly');
      const [rows, cursor] = await Promise.all([
        result(tx.objectStore(CHATS).getAll() as IDBRequest<ChatRecord[]>),
        result(tx.objectStore(META).get('cursor') as IDBRequest<Cursor | undefined>),
      ]);
      return {
        cursor: cursor ?? { seq: 0, epoch: null },
        chats: rows.map((r) => ({ accountId: r.a, chat: r.data })),
      };
    },

    apply(changes, cursor, isChannel) {
      const tx = db.transaction([CHATS, MESSAGES, META], 'readwrite');
      const chats = tx.objectStore(CHATS);
      const messages = tx.objectStore(MESSAGES);
      const grown = new Map<string, [string, number]>();
      for (const ch of changes) {
        const a = ch.accountId;
        const c = ch.chatId;
        if (ch.entity === 'chat') {
          if (ch.op === 'upsert' && ch.data) {
            chats.put({ a, c, data: ch.data as SyncedChat } satisfies ChatRecord);
          } else {
            chats.delete([a, c]);
            messages.delete(chatRange(a, c));
          }
          continue;
        }
        const id = ch.messageId;
        if (id == null) continue;
        if (ch.op === 'upsert' && ch.data) {
          messages.put({ a, c, id, data: ch.data as MessageBase } satisfies MessageRecord);
          grown.set(`${a}:${c}`, [a, c]);
        } else if (c !== 0) {
          messages.delete([a, c, id]);
        } else {
          // Telegram did not say the chat: the id is gone from every non-channel chat.
          const lookup = messages.index('byId').getAll([a, id]) as IDBRequest<MessageRecord[]>;
          lookup.onsuccess = () => {
            for (const rec of lookup.result) {
              if (!isChannel(a, rec.c)) messages.delete([a, rec.c, rec.id]);
            }
          };
        }
      }
      for (const [a, c] of grown.values()) {
        const count = messages.count(chatRange(a, c));
        count.onsuccess = () => {
          let extra = count.result - MESSAGES_PER_CHAT;
          if (extra <= 0) return;
          const walk = messages.openCursor(chatRange(a, c));
          walk.onsuccess = () => {
            const cur = walk.result;
            if (!cur || extra <= 0) return;
            cur.delete();
            extra -= 1;
            cur.continue();
          };
        };
      }
      tx.objectStore(META).put(cursor, 'cursor');
      return done(tx);
    },

    async messages(accountId, chatId, limit) {
      const tx = db.transaction(MESSAGES, 'readonly');
      const out: MessageBase[] = [];
      await new Promise<void>((resolve, reject) => {
        const walk = tx.objectStore(MESSAGES).openCursor(chatRange(accountId, chatId), 'prev');
        walk.onerror = () => reject(walk.error);
        walk.onsuccess = () => {
          const cur = walk.result;
          if (!cur || out.length >= limit) return resolve();
          out.push((cur.value as MessageRecord).data);
          cur.continue();
        };
      });
      return out.reverse();
    },

    forget(accountId) {
      const tx = db.transaction([CHATS, MESSAGES], 'readwrite');
      tx.objectStore(CHATS).delete(IDBKeyRange.bound([accountId, -Infinity], [accountId, Infinity]));
      tx.objectStore(MESSAGES).delete(IDBKeyRange.bound([accountId, -Infinity, -Infinity], [accountId, Infinity, Infinity]));
      return done(tx);
    },

    clear(cursor) {
      const tx = db.transaction([CHATS, MESSAGES, META], 'readwrite');
      tx.objectStore(CHATS).clear();
      tx.objectStore(MESSAGES).clear();
      tx.objectStore(META).put(cursor, 'cursor');
      return done(tx);
    },

    close() {
      db.close();
    },
  };
}

/** Forget the local copy of a server (sign-out, another server). */
export function deleteSyncCache(name: string, idb: IDBFactory = indexedDB): Promise<void> {
  return new Promise((resolve) => {
    const req = idb.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
