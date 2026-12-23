// Keeps the left rail (order, folders, page hints) the same in every browser and device of one server.
// The server's copy is the truth; the copy in this browser is only what the rail starts with.
// A change is saved after a short pause (a folder name is typed letter by letter), the last save wins.
import { parseLayout, type RailLayout } from './railLayout';

export interface RailContent {
  layout: RailLayout;
  pageHints: Record<string, string>;
}

/** What the server answers; revision 0 means nothing was saved yet. */
export interface ServerRail extends RailContent {
  revision: number;
}

export interface RailSyncDeps {
  /** Throws an error with `status` 404 when the server is older than the rail routes. */
  fetch: () => Promise<ServerRail>;
  save: (content: RailContent) => Promise<ServerRail>;
  read: () => RailContent;
  /** Shows the server's rail and keeps it as this browser's copy. */
  apply: (content: RailContent) => void;
  /** The rail is settled: agent pages may be put into folders now. */
  ready: () => void;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  delayMs?: number;
  retryMs?: number;
}

/** The server revision this browser's copy is based on; absent until the first contact with a server that keeps the rail. */
const REVISION_KEY = 'vasya-rail-revision';
/** Set while a change made here has not reached the server. */
const UNSAVED_KEY = 'vasya-rail-unsaved';
/** The rail this browser had before the server's copy first replaced it. */
const BACKUP_KEY = 'vasya-rail-backup';

const hasFolders = (layout: RailLayout) => layout.some((e) => e.kind === 'folder');
const statusOf = (err: unknown) => (err as { status?: number } | null)?.status;

export function createRailSync(deps: RailSyncDeps) {
  const { delayMs = 400, retryMs = 5000 } = deps;
  let revision: number | null = null;
  /** An older server: the rail stays in this browser. */
  let unsupported = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let loading: Promise<void> | null = null;
  let edits = 0;
  /** The newest revision the event stream has named. */
  let announced = 0;

  const get = (key: string) => {
    try { return deps.storage.getItem(key); } catch { return null; }
  };
  const put = (key: string, value: string | null) => {
    try {
      if (value === null) deps.storage.removeItem(key);
      else deps.storage.setItem(key, value);
    } catch { /* a storage that refuses writes: the server still has the rail */ }
  };
  const setRevision = (next: number) => {
    revision = next;
    put(REVISION_KEY, String(next));
  };

  const retryLater = (run: () => void) => {
    clearTimeout(retry);
    if (!stopped) retry = setTimeout(run, retryMs);
  };

  async function push(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (saving || stopped) return;
    saving = true;
    const sent = edits;
    try {
      const saved = await deps.save(deps.read());
      setRevision(saved.revision);
      if (edits === sent) put(UNSAVED_KEY, null);
    } catch (err) {
      const status = statusOf(err);
      console.warn('[rail] the server did not save the rail:', err);
      // A refusal (4xx) would be refused again; an unreachable server is asked later.
      if (!status || status >= 500 || status === 429) retryLater(() => void push());
      return;
    } finally {
      saving = false;
    }
    if (stopped) return;
    if (edits !== sent) schedule();
    else if (announced > (revision ?? 0)) void load();
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void push(), delayMs);
  }

  async function reload(): Promise<void> {
    let server: ServerRail;
    try {
      server = await deps.fetch();
    } catch (err) {
      if (stopped) return;
      if (statusOf(err) === 404) {
        unsupported = true;
        deps.ready();
      } else {
        retryLater(() => void load());
      }
      return;
    }
    // A change is on its way out: it will be the newest one, so the answer is already old.
    if (stopped || saving || timer) return;
    const saved = get(REVISION_KEY);
    const based = saved === null ? null : Number(saved);
    const local = deps.read();
    const layout = parseLayout(server.layout);
    let upload = false;
    if (based === null) {
      if (local.layout.length > 0) put(BACKUP_KEY, JSON.stringify(local));
      // Folders made before the server kept them move there, unless it has folders already.
      upload = hasFolders(local.layout) && !hasFolders(layout);
    } else {
      upload = get(UNSAVED_KEY) !== null && based === server.revision;
    }
    setRevision(server.revision);
    if (!upload) {
      if (server.revision > 0) deps.apply({ layout, pageHints: server.pageHints ?? {} });
      put(UNSAVED_KEY, null);
    }
    deps.ready();
    if (upload) await push();
  }

  /** Reads the server's rail. Call at start and whenever changes may have been missed. */
  function load(): Promise<void> {
    if (stopped || unsupported) return Promise.resolve();
    clearTimeout(retry);
    loading ??= reload().finally(() => { loading = null; });
    return loading;
  }

  return {
    load,
    /** The rail changed here. `auto`: the app placed an agent page, nobody moved anything. */
    changed(auto: boolean): void {
      if (stopped || unsupported) return;
      // Automatic placement never makes the server's first copy: another browser may hold the real folders.
      if (auto && !revision) return;
      edits += 1;
      put(UNSAVED_KEY, '1');
      if (revision !== null && !loading) schedule();
    },
    /** The server announced a revision. */
    announced(next: number): void {
      announced = Math.max(announced, next);
      if (saving || timer || next === revision) return;
      void load();
    },
    stop(): void {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(retry);
    },
  };
}
