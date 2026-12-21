/**
 * On-demand chat pictures: one load per chat, a few at a time, kept for the session.
 *
 * The web version gets Telegram chats without pictures (vasya-server serves each one on
 * request instead of sending paths on its own disk), and an account can have thousands of
 * chats, so a picture is asked for only when its chat is on screen.
 */

export interface AvatarLoaderOptions {
  /** Loads one chat's picture: a URL the page can show, or null when the chat has none. */
  load: (accountId: string, chatId: number) => Promise<string | null>;
  /** Loads running at once. */
  concurrency?: number;
  /** How long a chat without a picture is not asked again. */
  missRetryMs?: number;
  /** How long a chat whose load failed is not asked again, unless the error names its own wait (`retryAfterMs`). */
  errorRetryMs?: number;
  /** Called for each picture dropped by `forget` (to revoke a blob URL). */
  onForget?: (url: string) => void;
  now?: () => number;
}

export interface AvatarLoader {
  /** The picture already loaded for this chat, if any. */
  peek(accountId: string, chatId: number): string | undefined;
  /**
   * The chat's picture, loading it when needed; null when it has none, the load failed, or every
   * caller gave up (aborted its signal) before the load started. A caller without a signal keeps
   * the load wanted until it finishes.
   */
  request(accountId: string, chatId: number, signal?: AbortSignal): Promise<string | null>;
  /** After a failed load (not a chat without a picture): how long until it may be asked again. */
  retryDelay(accountId: string, chatId: number): number | undefined;
  /** Drops what is known about an account's chats (the account was removed). */
  forget(accountId: string): void;
}

interface Job {
  promise: Promise<string | null>;
  /** Callers still waiting for it; at zero a load that has not started is dropped. */
  wanted: number;
  /** Takes the load out of the queue; set only while it waits there. */
  dequeue?: () => void;
}

export function createAvatarLoader(options: AvatarLoaderOptions): AvatarLoader {
  const { load, concurrency = 3, missRetryMs = 10 * 60_000, errorRetryMs = 60_000, onForget, now = Date.now } = options;
  const urls = new Map<string, string>();
  const retryAt = new Map<string, number>();
  /** Failed loads in a row per chat (as opposed to having no picture); each one doubles the wait. */
  const failures = new Map<string, number>();
  const MAX_WAIT_MS = 10 * 60_000;
  const jobs = new Map<string, Job>();
  // Rows put on screen together ask together: such a batch loads top row first, and a newer
  // batch goes before an older one, so after a scroll the rows now on screen are not behind
  // the ones scrolled past.
  const waiting: Array<{ resume: (granted: boolean) => void; batch: number }> = [];
  let batch = 0;
  let batchOpen = false;
  let active = 0;
  const keyOf = (accountId: string, chatId: number) => accountId + ':' + chatId;

  const currentBatch = (): number => {
    if (!batchOpen) {
      batchOpen = true;
      setTimeout(() => {
        batchOpen = false;
        batch++;
      }, 0);
    }
    return batch;
  };
  /** Resolves true when the load may start, false when it left the queue first. */
  const acquire = (onQueued: (dequeue: () => void) => void): Promise<boolean> => {
    const own = currentBatch();
    if (active < concurrency) {
      active++;
      return Promise.resolve(true);
    }
    return new Promise((resume) => {
      const entry = { resume, batch: own };
      waiting.push(entry);
      onQueued(() => {
        const at = waiting.indexOf(entry);
        if (at >= 0) {
          waiting.splice(at, 1);
          resume(false);
        }
      });
    });
  };
  // A finished load hands its place to the next one, so a new request cannot slip in between.
  const release = (): void => {
    let pick = -1;
    for (let i = 0; i < waiting.length; i++) if (pick < 0 || waiting[i].batch > waiting[pick].batch) pick = i;
    if (pick >= 0) waiting.splice(pick, 1)[0].resume(true);
    else active--;
  };

  const start = (key: string, accountId: string, chatId: number): Job => {
    const job: Job = { wanted: 0, promise: Promise.resolve(null) };
    job.promise = (async () => {
      const granted = await acquire((dequeue) => {
        job.dequeue = dequeue;
      });
      job.dequeue = undefined;
      if (!granted) {
        if (jobs.get(key) === job) jobs.delete(key);
        return null;
      }
      try {
        const found = await load(accountId, chatId);
        if (jobs.get(key) !== job) return found; // forgotten while loading
        failures.delete(key);
        if (found) {
          urls.set(key, found);
          retryAt.delete(key);
          return found;
        }
        retryAt.set(key, now() + missRetryMs);
        return null;
      } catch (err) {
        const asked = (err as { retryAfterMs?: unknown } | null)?.retryAfterMs;
        if (jobs.get(key) === job) {
          const count = (failures.get(key) ?? 0) + 1;
          failures.set(key, count);
          const base = typeof asked === 'number' && asked > 0 ? asked : errorRetryMs;
          retryAt.set(key, now() + Math.min(base * 2 ** (count - 1), Math.max(base, MAX_WAIT_MS)));
        }
        return null;
      } finally {
        release();
        if (jobs.get(key) === job) jobs.delete(key);
      }
    })();
    return job;
  };

  return {
    peek: (accountId, chatId) => urls.get(keyOf(accountId, chatId)),
    request(accountId, chatId, signal) {
      const key = keyOf(accountId, chatId);
      const url = urls.get(key);
      if (url) return Promise.resolve(url);
      if (signal?.aborted) return Promise.resolve(null);
      let job = jobs.get(key);
      if (!job) {
        if (now() < (retryAt.get(key) ?? 0)) return Promise.resolve(null);
        job = start(key, accountId, chatId);
        jobs.set(key, job);
      }
      const own = job;
      own.wanted++;
      signal?.addEventListener('abort', () => {
        own.wanted--;
        if (own.wanted === 0) own.dequeue?.();
      }, { once: true });
      return own.promise;
    },
    retryDelay(accountId, chatId) {
      const key = keyOf(accountId, chatId);
      if (!failures.has(key)) return undefined;
      return Math.max(0, (retryAt.get(key) ?? 0) - now());
    },
    forget(accountId) {
      const prefix = accountId + ':';
      for (const key of [...failures.keys()]) if (key.startsWith(prefix)) failures.delete(key);
      for (const [key, url] of urls) {
        if (!key.startsWith(prefix)) continue;
        urls.delete(key);
        onForget?.(url);
      }
      for (const key of [...retryAt.keys()]) if (key.startsWith(prefix)) retryAt.delete(key);
      for (const [key, job] of jobs) {
        if (!key.startsWith(prefix)) continue;
        jobs.delete(key);
        job.dequeue?.();
      }
    },
  };
}
