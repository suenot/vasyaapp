import type { TelegramTransport } from './types';
import { providerOf, type ProviderKind } from './providerRegistry';
import { messengerApi, messengerBlob, type MessengerChat, type MessengerMedia, type MessengerMessage } from '../services/messengerApi';
import type { Chat, MediaInfo, Message } from '../types/telegram';

/**
 * WhatsApp and email accounts in the same interface as Telegram.
 *
 * The UI talks to the engine through the transport with Telegram-shaped commands
 * (`get_cached_chats`, `get_messages`, `send_message`, ...) and Telegram-shaped data (numeric
 * chat and message ids). This wrapper answers those commands for accounts that belong to a
 * messenger provider by calling the engine's generic provider routes and converting the result.
 * Every other command, and every Telegram account, goes straight to the real transport.
 */

// --- ids ------------------------------------------------------------------------------------

/** Stable 53-bit hash (cyrb53): provider ids are strings, the UI wants numbers. */
function hash53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)) || 1;
}

const chatNumber = (account: string, chat: string) => hash53(account + '\u0000' + chat);
const messageNumber = (account: string, chat: string, message: string) => hash53(account + '\u0000' + chat + '\u0000' + message);

/** account id + numeric chat id -> the provider's own chat id. */
const chatKeys = new Map<string, string>();
const keyOf = (account: string, chat: number) => account + ':' + chat;
/** account id + numeric message id -> the provider's own message id (attachments are fetched by it). */
const messageKeys = new Map<string, string>();

const MEDIA_TYPES: Record<string, MediaInfo['media_type']> = {
  image: 'photo', video: 'video', audio: 'audio', voice: 'voice', document: 'document', sticker: 'sticker',
};
const mediaType = (kind: string): MediaInfo['media_type'] => MEDIA_TYPES[kind] ?? 'other';
function mediaInfo(media: MessengerMedia): MediaInfo {
  return {
    media_type: mediaType(media.kind),
    file_name: media.name ?? undefined,
    file_size: media.size ?? undefined,
    mime_type: media.mime ?? undefined,
  };
}

// --- shaping --------------------------------------------------------------------------------

const RAW_JID = /^(\d+)(?::\d+)?@(lid|hosted\.lid|s\.whatsapp\.net|g\.us|c\.us)$/;

/** A WhatsApp id such as 154628184350723@lid is not a name; show something a person can read. */
function readableName(value: string): string {
  const match = RAW_JID.exec(value);
  if (!match) return value;
  const [, digits, server] = match;
  if (server === 's.whatsapp.net' || server === 'c.us') return '+' + digits;
  if (server === 'g.us') return 'Group …' + digits.slice(-4);
  return 'Contact …' + digits.slice(-4);
}

function chatType(provider: ProviderKind, id: string): Chat['chatType'] {
  return provider === 'whatsapp' && id.endsWith('@g.us') ? 'group' : 'user';
}

function toChat(account: string, provider: ProviderKind, chat: MessengerChat, latest?: MessengerMessage): Chat {
  const id = chatNumber(account, chat.id);
  chatKeys.set(keyOf(account, id), chat.id);
  return {
    id,
    title: readableName(chat.title || chat.id),
    username: chat.username ?? undefined,
    unreadCount: 0,
    chatType: chatType(provider, chat.id),
    lastMessage: latest?.text || undefined,
    isForum: false,
    isMuted: false,
  };
}

function toMessage(account: string, m: MessengerMessage): Message {
  const chat = chatNumber(account, m.chat_id);
  const id = messageNumber(account, m.chat_id, m.id);
  messageKeys.set(account + ':' + id, m.id);
  return {
    id,
    chat_id: chat,
    account_id: account,
    sender_name: m.outgoing ? undefined : (m.sender ? readableName(m.sender) : undefined),
    text: m.text || undefined,
    date: m.timestamp,
    is_outgoing: m.outgoing === true,
    has_media: !!m.media,
    media_type: m.media ? mediaType(m.media.kind) : undefined,
    media: m.media ? [mediaInfo(m.media)] : undefined,
  };
}

const route = (provider: ProviderKind, account: string) => '/providers/' + provider + '/accounts/' + encodeURIComponent(account) + '/chats';

// --- the wrapper ----------------------------------------------------------------------------

type Handler = (payload: any) => void;

export class ProviderTransport implements TelegramTransport {
  private listeners = new Map<string, Set<Handler>>();
  private bridged = false;

  constructor(private readonly base: TelegramTransport) {}

  get isNative(): boolean {
    return this.base.isNative;
  }

  convertFileSrc(filePath: string): string {
    // Attachments of messenger accounts arrive as blob: URLs, which need no conversion.
    if (filePath.startsWith('blob:')) return filePath;
    return this.base.convertFileSrc(filePath);
  }

  sendMedia<T>(bytes: Uint8Array, headers: Record<string, string>): Promise<T> {
    return this.base.sendMedia<T>(bytes, headers);
  }

  async subscribe(event: string, handler: Handler): Promise<() => void> {
    void this.ensureBridge();
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    set.add(handler);
    const unbase = await this.base.subscribe(event, handler);
    return () => {
      set!.delete(handler);
      unbase();
    };
  }

  async call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    const account = args?.accountId;
    const provider = providerOf(account);
    if (!provider || typeof account !== 'string') return this.base.call<T>(command, args);
    return (await this.provider(provider, account, command, args ?? {})) as T;
  }

  private emit(event: string, payload: unknown): void {
    this.listeners.get(event)?.forEach((handler) => {
      try { handler(payload); } catch (cause) { console.error('[providers] handler for ' + event + ' threw', cause); }
    });
  }

  /** The engine announces incoming WhatsApp messages; re-emit them the way Telegram ones look. */
  private async ensureBridge(): Promise<void> {
    if (this.bridged) return;
    this.bridged = true;
    try {
      await this.base.subscribe('whatsapp:new-message', (event: any) => { void this.onIncoming(event); });
    } catch { /* no realtime channel (desktop without a server): the open chat refreshes when reopened */ }
  }

  private async onIncoming(event: { accountId?: string; chatId?: string; message?: { id?: string; text?: string; timestamp?: number; sender?: string; media?: MessengerMedia | null } }): Promise<void> {
    const account = event.accountId;
    const provider = providerOf(account);
    if (!account || !provider || !event.chatId || !event.message) return;
    if (!chatKeys.has(keyOf(account, chatNumber(account, event.chatId)))) {
      // A chat we have not listed yet: list again so it appears in the sidebar.
      const chats = await this.listChats(provider, account).catch(() => []);
      for (const chat of chats) this.emit('chat-loaded', chat);
    }
    const message = event.message;
    const rawId = String(message.id ?? message.timestamp ?? Date.now());
    const id = messageNumber(account, event.chatId, rawId);
    messageKeys.set(account + ':' + id, rawId);
    this.emit('telegram:new-message', {
      accountId: account,
      chatId: chatNumber(account, event.chatId),
      id,
      text: message.text ?? null,
      date: message.timestamp || Math.floor(Date.now() / 1000),
      isOutgoing: false,
      senderName: message.sender ? readableName(message.sender) : undefined,
      hasMedia: !!message.media,
      mediaType: message.media ? mediaType(message.media.kind) : undefined,
      media: message.media ? [{ mediaType: mediaType(message.media.kind), fileSize: message.media.size ?? undefined, mimeType: message.media.mime ?? undefined }] : undefined,
    });
  }

  /** Chats of one account, newest conversation first, each with its last message as the preview. */
  private async listChats(provider: ProviderKind, account: string): Promise<Chat[]> {
    const base = route(provider, account);
    const chats = await messengerApi<MessengerChat[]>('GET', base + '?limit=200');
    const latest = await Promise.all(chats.slice(0, 80).map((chat) =>
      messengerApi<MessengerMessage[]>('GET', base + '/' + encodeURIComponent(chat.id) + '/messages?limit=1')
        .then((list) => list[0])
        .catch(() => undefined),
    ));
    const rows = chats.map((chat, index) => ({ chat, last: latest[index] }));
    rows.sort((a, b) => (b.last?.timestamp ?? 0) - (a.last?.timestamp ?? 0));
    return rows.map(({ chat, last }) => toChat(account, provider, chat, last));
  }

  private async rawChatId(provider: ProviderKind, account: string, chat: number): Promise<string> {
    let raw = chatKeys.get(keyOf(account, chat));
    if (!raw) {
      await this.listChats(provider, account);
      raw = chatKeys.get(keyOf(account, chat));
    }
    if (!raw) throw new Error('Chat not found');
    return raw;
  }

  private async provider(provider: ProviderKind, account: string, command: string, a: Record<string, any>): Promise<unknown> {
    switch (command) {
      case 'get_cached_chats':
      case 'get_chats':
        return this.listChats(provider, account);

      case 'start_loading_chats': {
        const chats = await this.listChats(provider, account);
        // Same stream the Telegram engine uses: one event per chat, then "done".
        setTimeout(() => {
          for (const chat of chats) this.emit('chat-loaded', chat);
          this.emit('chats-loading-complete', chats.length);
        }, 0);
        return null;
      }

      case 'get_messages': {
        const raw = await this.rawChatId(provider, account, a.chatId);
        // The provider routes have no cursor yet: the first page is all there is.
        if (a.offsetId) return [];
        const limit = Math.min(Number(a.limit) || 50, 200);
        const list = await messengerApi<MessengerMessage[]>('GET', route(provider, account) + '/' + encodeURIComponent(raw) + '/messages?limit=' + limit);
        return list.map((m) => toMessage(account, m));
      }

      case 'send_message': {
        const raw = await this.rawChatId(provider, account, a.chatId);
        const sent = await messengerApi<MessengerMessage>('POST', route(provider, account) + '/' + encodeURIComponent(raw) + '/messages', { text: a.text });
        return toMessage(account, { ...sent, chat_id: sent.chat_id || raw, outgoing: true });
      }

      case 'logout':
        await messengerApi('DELETE', '/' + provider + '/accounts/' + encodeURIComponent(account));
        return null;

      case 'download_media': {
        if (provider !== 'whatsapp') throw new Error('Attachments are not available for email accounts yet');
        const raw = messageKeys.get(account + ':' + a.messageId);
        if (!raw) throw new Error('Message not found');
        const blob = await messengerBlob('/whatsapp/accounts/' + encodeURIComponent(account) + '/messages/' + encodeURIComponent(raw) + '/media');
        const mime = blob.type || 'application/octet-stream';
        const type: MediaInfo['media_type'] = mime.startsWith('image/') ? (mime === 'image/webp' ? 'sticker' : 'photo')
          : mime.startsWith('video/') ? 'video'
          : mime.startsWith('audio/') ? (mime.includes('ogg') ? 'voice' : 'audio')
          : 'document';
        const info: MediaInfo = { media_type: type, file_path: URL.createObjectURL(blob), file_size: blob.size, mime_type: mime };
        return [info];
      }

      case 'mark_messages_read':
        return null;

      // Telegram-only lookups the interface makes for any account: nothing to show.
      case 'get_my_avatar':
        return null;
      case 'get_user_photos':
      case 'get_forum_topics':
      case 'get_contacts':
      case 'search_messages':
      case 'search_all_messages':
      case 'global_search':
        return [];

      default:
        throw new Error("'" + command + "' is not available for " + (provider === 'whatsapp' ? 'WhatsApp' : 'email') + ' accounts yet');
    }
  }
}
