import type { TranslationKey } from '../i18n/locales/en';

export type AutomationKind = 'linkedin' | 'x' | 'instagram' | 'pinterest' | 'tiktok' | 'threads' | 'facebook' | 'youtube';

interface AutomationNetwork {
  name: string;
  /** What else to know before signing in. */
  noteKey?: TranslationKey;
  /** The chats are comments: what is sent there is published for everyone. The app says so before a send, and the engine refuses a send that does not. */
  public?: true;
}

/**
 * Networks without an open API for personal messages. A local `<id>-automation` service reads each one
 * through a browser window, and the engine serves them all through the same routes. An entry here is the
 * whole network for the app's logic; its colours are in the stylesheets and its mark is in ServiceIcon.
 * No runtime imports: the provider registry needs this list.
 */
export const AUTOMATION_NETWORKS: Readonly<Record<AutomationKind, AutomationNetwork>> = {
  linkedin: { name: 'LinkedIn' },
  x: { name: 'X', noteKey: 'automation_x_note' },
  instagram: { name: 'Instagram', noteKey: 'automation_instagram_note' },
  pinterest: { name: 'Pinterest', noteKey: 'automation_pinterest_note' },
  tiktok: { name: 'TikTok', noteKey: 'automation_tiktok_note' },
  threads: { name: 'Threads', noteKey: 'automation_threads_note' },
  facebook: { name: 'Facebook', noteKey: 'automation_facebook_note' },
  youtube: { name: 'YouTube', noteKey: 'automation_youtube_note', public: true },
};

export const AUTOMATION_KINDS = Object.keys(AUTOMATION_NETWORKS) as AutomationKind[];

export const isAutomationKind = (kind: unknown): kind is AutomationKind => (AUTOMATION_KINDS as unknown[]).includes(kind);

export const isPublicKind = (kind: unknown): boolean => isAutomationKind(kind) && !!AUTOMATION_NETWORKS[kind].public;
