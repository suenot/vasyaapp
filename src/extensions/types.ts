// The public contract between the client and an optional extension. Extensions are plain ES
// modules served by the owner's own instance; see docs/extensions.md.

/** Where an extension can draw. */
export type SlotName = 'chat-info' | 'chat-header' | 'chat-banner';

export const SLOT_NAMES: readonly SlotName[] = ['chat-info', 'chat-header', 'chat-banner'];

/** What the open chat is, as an extension sees it. A frozen plain object; a new one on every change. */
export interface ExtensionContext {
  readonly accountId: string;
  /** The messenger of the account. */
  readonly channel: 'telegram' | 'whatsapp' | 'email' | (string & {});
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

/** The default export of an extension module. */
export interface Extension {
  name?: string;
  slots?: Partial<Record<SlotName, Slot>>;
}

/** One line of /extensions/index.json. */
export interface ManifestEntry {
  name: string;
  entry: string;
}

/** An extension that loaded and has at least one valid slot. */
export interface LoadedExtension {
  name: string;
  slots: Partial<Record<SlotName, Slot>>;
}
