// The public contract between the client and an optional extension. Extensions are plain ES
// modules served by the owner's own instance; see docs/extensions.md.

/** Where an extension can draw. */
export type SlotName = 'chat-info' | 'chat-header' | 'chat-banner';

export const SLOT_NAMES: readonly SlotName[] = ['chat-info', 'chat-header', 'chat-banner'];

/** What the open chat is, as an extension sees it. A frozen plain object; a new one on every change. */
export interface ExtensionContext {
  readonly accountId: string;
  /** The messenger of the account. */
  readonly channel: 'telegram' | 'whatsapp' | 'email' | 'discord' | 'linkedin' | 'x' | 'instagram' | 'pinterest' | 'tiktok' | 'threads' | 'facebook' | 'youtube' | (string & {});
  /** The client's numeric chat id. */
  readonly chatId: number;
  /** 'user', 'group', 'channel', ... when known. */
  readonly chatType?: string;
  readonly title: string;
  /** The provider's own chat id (a WhatsApp JID, an email thread id); null for Telegram or before the chat list named it. */
  readonly rawChatId: string | null;
  /** The contact's phone (digits) when the chat names it; null otherwise. */
  readonly phone: string | null;
}

/** What mount may return to follow the chat and to clean up. */
export interface SlotHandle {
  update?(ctx: ExtensionContext): void;
  destroy?(): void;
}

/** A slot renders plain DOM into the element the client gives it. */
export interface Slot {
  mount(el: HTMLElement, ctx: ExtensionContext): void | (() => void) | SlotHandle;
}

/** How a chat is named on screen, when an extension knows better than the messenger. */
export interface ChatLabel {
  /** Replaces the chat's title in the chat list, the chat header and the chat info panel. */
  readonly title: string;
  /** One short line under the name (a company, what it ships). */
  readonly subtitle?: string;
  /** Shown as the contact's phone when the chat itself names none. */
  readonly phone?: string;
}

/** Names chats. Only one-to-one chats ('user') reach it; groups and channels keep their own titles. */
export interface Titles {
  /** Synchronous and cheap: called from list rows, many times. Return null to leave the chat as it is. */
  resolve(ctx: ExtensionContext): ChatLabel | null;
  /** The extension calls cb when its data changed (loaded, refreshed); the client re-renders labels. Returns an unsubscribe. */
  subscribe?(cb: () => void): () => void;
}

/** The default export of an extension module. */
export interface Extension {
  name?: string;
  slots?: Partial<Record<SlotName, Slot>>;
  titles?: Titles;
}

/** One line of /extensions/index.json. */
export interface ManifestEntry {
  name: string;
  entry: string;
}

/** An extension that loaded and has at least one valid slot or a titles resolver. */
export interface LoadedExtension {
  name: string;
  slots: Partial<Record<SlotName, Slot>>;
  titles?: Titles;
}
