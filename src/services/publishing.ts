// Posts to the social networks: what a network takes, what is wrong with a draft, and the requests to the engine.
import type { TranslationKey } from '../i18n/locales/en';
import { AUTOMATION_NETWORKS, type AutomationKind } from '../transport/automationNetworks';
import { accountsPath } from './automation';
import { messengerApi, messengerForm } from './messengerApi';

export type Audience = 'public' | 'friends' | 'private';
export interface PostKind { id: string; min_files: number; max_files: number; types: string[]; max_bytes: number; needs_text: boolean }
/** What a network takes as a post. The first audience is the default. */
export interface Publishing { kinds: PostKind[]; max_text: number; audiences: Audience[]; ai_label: boolean }
export type PostStatus = 'preparing' | 'submitting' | 'published' | 'failed' | 'uncertain';
export interface PostRow { request_id: string; status: PostStatus; url?: string | null; error?: { code: string; message: string } | null }
export interface Draft { text: string; files: File[]; audience: Audience | null; aiGenerated: boolean }

export const AUDIENCE_KEYS: Record<Audience, TranslationKey> = { public: 'everybody', friends: 'post_audience_friends', private: 'post_audience_private' };

const ending = (name: string): string => (name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '');

/** The kind of post these files make, the way the service tells it. */
export const kindOf = (publishing: Publishing, files: readonly { name: string }[]): PostKind | undefined =>
  publishing.kinds.find((kind) => kind.min_files <= files.length && files.length <= kind.max_files && files.every((file) => kind.types.includes(ending(file.name))));

/** The file endings the network takes, for the file dialog. */
export const acceptedTypes = (publishing: Publishing): string => [...new Set(publishing.kinds.flatMap((kind) => kind.types))].join(',');

/** Length as the service counts it: characters, not UTF-16 units. */
export const textLength = (text: string): number => Array.from(text.trim()).length;

export const megabytes = (bytes: number): string => Math.floor(bytes / 1024 ** 2) + ' MB';

/** An audience the network has; a draft kept from another network may name one it does not. */
export const audienceOf = (publishing: Publishing, wanted: Audience | null): Audience =>
  (wanted && publishing.audiences.includes(wanted) ? wanted : publishing.audiences[0]);

export interface DraftProblem { key: TranslationKey; params: Record<string, string> }

/** Why this draft cannot be published. `null`: it can. An empty draft is reported without a text, so that nobody is told off before typing. */
export function draftProblem(kind: AutomationKind, publishing: Publishing, draft: Draft): DraftProblem | 'empty' | null {
  const network = AUTOMATION_NETWORKS[kind].name;
  const length = textLength(draft.text);
  const post = kindOf(publishing, draft.files);
  if (!post) return draft.files.length > 0 ? { key: 'post_files_refused', params: { network } } : length > 0 ? { key: 'post_needs_media', params: { network } } : 'empty';
  const large = draft.files.find((file) => file.size > post.max_bytes);
  if (large) return { key: 'post_file_too_large', params: { name: large.name, size: megabytes(post.max_bytes) } };
  if (length > publishing.max_text) return { key: 'post_text_too_long', params: { count: String(length), max: String(publishing.max_text) } };
  return post.needs_text && length === 0 ? 'empty' : null;
}

/** An id the service keeps with the post: the same id is never published twice. */
export function newRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return 'post-' + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const postsPath = (kind: AutomationKind, account: string): string => accountsPath(kind) + '/' + encodeURIComponent(account) + '/posts';

export const fetchPublishing = async (kind: AutomationKind): Promise<Publishing | null> =>
  (await messengerApi<{ publishing: Publishing | null }>('GET', '/' + kind + '/publishing')).publishing;

export const fetchPost = (kind: AutomationKind, account: string, request: string): Promise<PostRow> =>
  messengerApi<PostRow>('GET', postsPath(kind, account) + '/' + encodeURIComponent(request));

export const latestPost = async (kind: AutomationKind, account: string): Promise<PostRow | undefined> =>
  (await messengerApi<{ posts: PostRow[] }>('GET', postsPath(kind, account) + '?limit=1')).posts[0];

/** `public=true` tells the engine that the person confirmed it; without it nothing is published. */
export function sendPost(kind: AutomationKind, account: string, request: string, draft: Draft, publishing: Publishing): Promise<PostRow> {
  const form = new FormData();
  // The service reads the description first, then the files as they come.
  form.append('post', JSON.stringify({
    request_id: request, text: draft.text, audience: audienceOf(publishing, draft.audience), ai_generated: publishing.ai_label && draft.aiGenerated,
  }));
  for (const file of draft.files) form.append('media', file, file.name);
  return messengerForm<PostRow>(postsPath(kind, account) + '?public=true', form);
}
