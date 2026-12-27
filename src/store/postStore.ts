import { create } from './create';
import { HttpError } from '../transport/http';
import type { AutomationKind } from '../transport/automationNetworks';
import { fetchPost, fetchPublishing, latestPost, newRequestId, sendPost, type Draft, type PostRow, type Publishing } from '../services/publishing';

/** `uploading`: on its way to the service. `unknown`: the server cannot be asked what became of it. */
export type RunningStatus = PostRow['status'] | 'uploading' | 'unknown';
export interface RunningPost { kind: AutomationKind; account: string; request: string; status: RunningStatus; url: string | null; error: string | null }

const EMPTY: Draft = { text: '', files: [], audience: null, aiGenerated: false };
const POLL_MS = 2500;
const LOST_AFTER = 4;

interface PostStore {
  /** Networks whose service publishes posts. */
  networks: Partial<Record<AutomationKind, Publishing>>;
  /** Kept while the app is open, so that closing the window does not lose it. */
  draft: Draft;
  /** The one post that is being published or whose result was not dismissed yet. */
  post: RunningPost | null;
  loadNetworks: (kinds: readonly AutomationKind[]) => Promise<void>;
  edit: (patch: Partial<Draft>) => void;
  publish: (kind: AutomationKind, account: string) => Promise<void>;
  /** Shows a post that was still being published when the app was closed. */
  adopt: (kind: AutomationKind, account: string) => Promise<void>;
  /** Asks again what became of a post. */
  check: () => Promise<void>;
  dismiss: () => void;
}

export const isRunning = (status: RunningStatus): boolean => status === 'uploading' || status === 'preparing' || status === 'submitting';

const messageOf = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));
const pause = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

export const usePostStore = create<PostStore>()((set, get) => {
  // The draft keeps its id until it is edited: publishing it again after a failure cannot make a second post.
  let request = newRequestId();

  const update = (id: string, patch: Partial<RunningPost>) => {
    const post = get().post;
    if (post?.request !== id) return;
    set({ post: { ...post, ...patch } });
    if (patch.status === 'published') { request = newRequestId(); set({ draft: EMPTY }); }
  };
  const show = (id: string, row: PostRow) => update(id, { status: row.status, url: row.url ?? null, error: row.error?.message ?? null });

  /** Asks about the post until it is settled. `missing`: what it means when the service does not know it. */
  const follow = async (post: RunningPost, missing: string) => {
    for (let lost = 0; get().post?.request === post.request;) {
      try {
        const row = await fetchPost(post.kind, post.account, post.request);
        show(post.request, row);
        if (!isRunning(row.status)) return;
        lost = 0;
      } catch (cause) {
        if (cause instanceof HttpError && cause.status === 404) { update(post.request, { status: 'failed', error: missing }); return; }
        if (++lost >= LOST_AFTER) { update(post.request, { status: 'unknown', error: messageOf(cause) }); return; }
      }
      await pause(POLL_MS);
    }
  };

  return {
    networks: {},
    draft: EMPTY,
    post: null,
    loadNetworks: async (kinds) => {
      const found = await Promise.all(kinds.map(async (kind) => [kind, await fetchPublishing(kind).catch(() => null)] as const));
      set({ networks: Object.fromEntries(found.filter(([, publishing]) => publishing)) });
    },
    edit: (patch) => {
      request = newRequestId();
      set({ draft: { ...get().draft, ...patch } });
    },
    publish: async (kind, account) => {
      const publishing = get().networks[kind];
      const running = get().post;
      if (!publishing || (running && isRunning(running.status))) return;
      const post: RunningPost = { kind, account, request, status: 'uploading', url: null, error: null };
      set({ post });
      try {
        show(post.request, await sendPost(kind, account, post.request, get().draft, publishing));
      } catch (cause) {
        // A clear refusal published nothing. Anything else may have lost only the answer.
        if (cause instanceof HttpError && cause.status < 500) { update(post.request, { status: 'failed', error: messageOf(cause) }); return; }
        await pause(POLL_MS);
        await follow(post, messageOf(cause));
        return;
      }
      if (isRunning(get().post?.status ?? 'failed')) await follow(post, '');
    },
    adopt: async (kind, account) => {
      const row = await latestPost(kind, account).catch(() => undefined);
      if (!row || get().post || !isRunning(row.status)) return;
      const post: RunningPost = { kind, account, request: row.request_id, status: row.status, url: null, error: null };
      set({ post });
      await follow(post, '');
    },
    check: async () => {
      const post = get().post;
      if (post) await follow(post, '');
    },
    dismiss: () => {
      const post = get().post;
      if (!post || isRunning(post.status)) return;
      // The person was told to look at the network first, so the same draft may now go out as a new post.
      // Any other draft keeps its id: if the post did go out, the service answers with it instead of making a second one.
      if (post.status === 'uncertain') request = newRequestId();
      set({ post: null });
    },
  };
});
