import type { TranslationKey } from '../i18n/locales/en';

export type AutomationKind = 'linkedin' | 'x' | 'instagram' | 'pinterest' | 'tiktok' | 'threads';

interface AutomationNetwork {
  name: string;
  /** What else to know before signing in. */
  noteKey?: TranslationKey;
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
};

export const AUTOMATION_KINDS = Object.keys(AUTOMATION_NETWORKS) as AutomationKind[];

export const isAutomationKind = (kind: unknown): kind is AutomationKind => (AUTOMATION_KINDS as unknown[]).includes(kind);
