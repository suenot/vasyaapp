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
  now?: () => number;
}

export interface AvatarLoader {
  /** The picture already loaded for this chat, if any. */
  peek(accountId: string, chatId: number): string | undefined;
  /** The chat's picture, loading it when needed; null when it has none or the load failed. */
  request(accountId: string, chatId: number): Promise<string | null>;
}

export function createAvatarLoader(options: AvatarLoaderOptions): AvatarLoader {
  const { load, concurrency = 3, missRetryMs = 10 * 60_000, errorRetryMs = 60_000, now = Date.now } = options;
  const urls = new Map<string, string>();
  const retryAt = new Map<string, number>();
  const jobs = new Map<string, Promise<string | null>>();
  // Rows put on screen together ask together: such a batch loads top row first, and a newer
  // batch goes before an older one, so after a scroll the rows now on screen are not behind
  // the ones scrolled past.
  const waiting: Array<{ resume: () => void; batch: number }> = [];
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
  const acquire = (): Promise<void> => {
    const own = currentBatch();
    if (active < concurrency) {
      active++;
      return Promise.resolve();
    }
    return new Promise((resume) => waiting.push({ resume, batch: own }));
  };
  // A finished load hands its place to the next one, so a new request cannot slip in between.
  const release = (): void => {
    let pick = -1;
    for (let i = 0; i < waiting.length; i++) if (pick < 0 || waiting[i].batch > waiting[pick].batch) pick = i;
    if (pick >= 0) waiting.splice(pick, 1)[0].resume();
    else active--;
  };

  return {
    peek: (accountId, chatId) => urls.get(keyOf(accountId, chatId)),
    request(accountId, chatId) {
      const key = keyOf(accountId, chatId);
      const url = urls.get(key);
      if (url) return Promise.resolve(url);
      const running = jobs.get(key);
      if (running) return running;
      if (now() < (retryAt.get(key) ?? 0)) return Promise.resolve(null);
      const job = (async () => {
        await acquire();
        try {
          const found = await load(accountId, chatId);
          if (found) {
            urls.set(key, found);
            retryAt.delete(key);
            return found;
          }
          retryAt.set(key, now() + missRetryMs);
          return null;
        } catch (err) {
          const asked = (err as { retryAfterMs?: unknown } | null)?.retryAfterMs;
          retryAt.set(key, now() + (typeof asked === 'number' && asked > 0 ? asked : errorRetryMs));
          return null;
        } finally {
          release();
          jobs.delete(key);
        }
      })();
      jobs.set(key, job);
      return job;
    },
  };
}
