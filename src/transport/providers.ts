import type { TelegramTransport } from './types';
import { AUTOMATION_KINDS, AUTOMATION_NETWORKS, isAutomationKind, type AutomationKind } from './automationNetworks';
import { providerOf, type ProviderKind } from './providerRegistry';
import { messengerApi, messengerBlob, messengerUpload, type MessengerChat, type MessengerMedia, type MessengerMessage } from '../services/messengerApi';

/** Account-scoped UI state (chat folders, tab order) that the base transport keeps for any account kind. */
const UI_STATE_COMMANDS = new Set(['get_folders', 'save_folder', 'delete_folder', 'get_tabs', 'save_tabs']);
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

/** The UI's number for a provider chat named by the provider's own id (the agent names chats that way). */
export function providerChatNumber(account: string, rawChatId: string): number {
  const id = chatNumber(account, rawChatId);
  chatKeys.set(keyOf(account, id), rawChatId);
  return id;
}

/** The provider's own id behind a UI chat number, once the chat list named it; null otherwise. */
export function providerRawChatId(account: string, chat: number): string | null {
  return chatKeys.get(keyOf(account, chat)) ?? null;
}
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

/** A Discord server channel is titled "<server> · #<channel>" by the engine; a DM carries the person's name. */
const DISCORD_CHANNEL = / · #/;

function chatType(provider: ProviderKind, { id, title, username }: MessengerChat): Chat['chatType'] {
  if (provider === 'discord') return DISCORD_CHANNEL.test(title) ? 'group' : 'user';
  // The engine gives the other person's handle on a social network; a group conversation has none.
  if (isAutomationKind(provider)) return username ? 'user' : 'group';
  return provider === 'whatsapp' && id.endsWith('@g.us') ? 'group' : 'user';
}

/** How the provider is named in messages to the person. */
const OTHER_NAME: Record<Exclude<ProviderKind, AutomationKind>, string> = { whatsapp: 'WhatsApp', email: 'email', discord: 'Discord' };
const providerName = (provider: ProviderKind): string => (isAutomationKind(provider) ? AUTOMATION_NETWORKS[provider].name : OTHER_NAME[provider]);

// --- pictures -------------------------------------------------------------------------------

/** account + jid -> blob URL of the profile picture (null: none, or not fetchable right now). */
const avatarUrls = new Map<string, string | null>();
const avatarJobs = new Map<string, Promise<string | null>>();
/** When a lookup last came back empty: asked again after a minute (the link may have been reconnecting). */
const avatarMiss = new Map<string, number>();
const AVATAR_RETRY_MS = 60_000;
const avatarKey = (account: string, jid: string) => account + ':' + jid;
/** Only real WhatsApp ids go to the engine: a phone number or a JID, never a display name. */
const AVATAR_JID = /^(me|\d+(@(lid|hosted\.lid|s\.whatsapp\.net|g\.us))?)$/;

/** At most three picture requests at once: the sidecar asks WhatsApp one by one anyway. */
let avatarActive = 0;
const avatarWaiting: Array<() => void> = [];
async function avatarSlot<T>(job: () => Promise<T>): Promise<T> {
  if (avatarActive >= 3) await new Promise<void>((resume) => avatarWaiting.push(resume));
  avatarActive++;
  try { return await job(); } finally {
    avatarActive--;
    avatarWaiting.shift()?.();
  }
}

function fetchAvatar(provider: ProviderKind, account: string, jid: string): Promise<string | null> {
  const key = avatarKey(account, jid);
  if (provider !== 'whatsapp' || !AVATAR_JID.test(jid)) return Promise.resolve(null);
  const url = avatarUrls.get(key);
  if (url) return Promise.resolve(url);
  if (Date.now() - (avatarMiss.get(key) ?? 0) < AVATAR_RETRY_MS) return Promise.resolve(null);
  let job = avatarJobs.get(key);
  if (!job) {
    job = avatarSlot(() => messengerBlob('/whatsapp/accounts/' + encodeURIComponent(account) + '/avatar/' + encodeURIComponent(jid)))
      .then((blob) => (blob.size > 0 ? URL.createObjectURL(blob) : null))
      .catch(() => null)
      .then((found) => {
        if (found) avatarUrls.set(key, found);
        else avatarMiss.set(key, Date.now());
        avatarJobs.delete(key);
        return found;
      });
    avatarJobs.set(key, job);
  }
  return job;
}

/** A number the server reports for a chat: a plus and 5 to 15 digits. */
const KNOWN_PHONE = /^\+\d{5,15}$/;

function toChat(account: string, provider: ProviderKind, chat: MessengerChat, latest?: MessengerMessage, unread = 0): Chat {
  const id = chatNumber(account, chat.id);
  chatKeys.set(keyOf(account, id), chat.id);
  const type = chatType(provider, chat);
  return {
    id,
    title: readableName(chat.title || chat.id),
    username: chat.username ?? undefined,
    phone: chat.phone && KNOWN_PHONE.test(chat.phone) ? chat.phone : undefined,
    unreadCount: unread,
    chatType: type,
    lastMessage: latest?.text?.trim() || undefined,
    lastMessageMedia: latest?.media ? mediaType(latest.media.kind) : undefined,
    lastMessageDate: latest?.timestamp || undefined,
    lastMessageOutgoing: latest?.outgoing === true,
    lastMessageSender: latest && !latest.outgoing && type === 'group' && latest.sender ? readableName(latest.sender) : undefined,
    avatarPath: avatarUrls.get(avatarKey(account, chat.id)) ?? undefined,
    isForum: false,
    isMuted: false,
  };
}

/** Who wrote it: the provider id when the engine has one (group members), else the name it shows. */
const author = (m: { sender?: string | null; sender_id?: string | null }) => m.sender_id || m.sender || undefined;

function toMessage(account: string, m: MessengerMessage): Message {
  const chat = chatNumber(account, m.chat_id);
  const id = messageNumber(account, m.chat_id, m.id);
  messageKeys.set(account + ':' + id, m.id);
  return {
    id,
    chat_id: chat,
    account_id: account,
    from_user_id: m.outgoing || !author(m) ? undefined : hash53('sender\u0000' + author(m)),
    sender_name: m.outgoing ? undefined : (m.sender ? readableName(m.sender) : undefined),
    sender_avatar: m.outgoing || !author(m) ? undefined : (avatarUrls.get(avatarKey(account, author(m)!)) ?? undefined),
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

  async sendMedia<T>(bytes: Uint8Array, headers: Record<string, string>): Promise<T> {
    const account = headers['x-account-id'];
    const provider = providerOf(account);
    if (!provider || !account) return this.base.sendMedia<T>(bytes, headers);
    if (provider !== 'whatsapp') throw new Error('Files cannot be sent from ' + providerName(provider) + ' accounts yet');
    const raw = await this.rawChatId(provider, account, Number(headers['x-chat-id']));
    const meta: Record<string, string> = {};
    for (const name of ['x-file-name', 'x-mime-type', 'x-caption']) {
      if (headers[name] !== undefined) meta[name] = headers[name];
    }
    const sent = await messengerUpload<MessengerMessage>('/whatsapp/accounts/' + encodeURIComponent(account) + '/chats/' + encodeURIComponent(raw) + '/media', bytes, meta);
    return toMessage(account, { ...sent, chat_id: sent.chat_id || raw, outgoing: true }) as unknown as T;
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
    // Folders and tabs are app UI state the engine keeps for every kind of account.
    if (!provider || typeof account !== 'string' || UI_STATE_COMMANDS.has(command)) return this.base.call<T>(command, args);
    return (await this.provider(provider, account, command, args ?? {})) as T;
  }

  private emit(event: string, payload: unknown): void {
    this.listeners.get(event)?.forEach((handler) => {
      try { handler(payload); } catch (cause) { console.error('[providers] handler for ' + event + ' threw', cause); }
    });
  }

  /** The engine announces incoming WhatsApp, Discord and social network messages; re-emit them the way Telegram ones look. */
  private async ensureBridge(): Promise<void> {
    if (this.bridged) return;
    this.bridged = true;
    try {
      for (const provider of ['whatsapp', 'discord', ...AUTOMATION_KINDS]) {
        await this.base.subscribe(provider + ':new-message', (payload: any) => { void this.onIncoming(payload); });
      }
    } catch { /* no realtime channel (desktop without a server): the open chat refreshes when reopened */ }
  }

  private async onIncoming(event: { accountId?: string; chatId?: string; message?: { id?: string; outgoing?: boolean; text?: string; timestamp?: number; sender?: string; sender_id?: string | null; media?: MessengerMedia | null } }): Promise<void> {
    const account = event.accountId;
    const provider = providerOf(account);
    if (!account || !provider || !event.chatId || !event.message) return;
    if (!chatKeys.has(keyOf(account, chatNumber(account, event.chatId)))) {
      // A chat we have not listed yet: list again so it appears in the sidebar.
      const chats = await this.listChats(provider, account).catch(() => []);
      for (const chat of chats) this.emit('chat-loaded', { ...chat, accountId: account });
      this.fillChatAvatars(provider, account, chats);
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
      isOutgoing: message.outgoing === true,
      fromUserId: message.outgoing ? undefined : author(message) ? hash53('sender\u0000' + author(message)) : undefined,
      senderName: !message.outgoing && message.sender ? readableName(message.sender) : undefined,
      senderAvatar: !message.outgoing && author(message) ? (avatarUrls.get(avatarKey(account, author(message)!)) ?? undefined) : undefined,
      hasMedia: !!message.media,
      mediaType: message.media ? mediaType(message.media.kind) : undefined,
      media: message.media ? [{ mediaType: mediaType(message.media.kind), fileSize: message.media.size ?? undefined, mimeType: message.media.mime ?? undefined }] : undefined,
    });
  }

  private listing = new Map<string, Promise<Chat[]>>();
  private avatarsFilledAt = new Map<string, number>();

  /** Chats of one account; callers asking at the same time share one listing. */
  private listChats(provider: ProviderKind, account: string): Promise<Chat[]> {
    const running = this.listing.get(account);
    if (running) return running;
    const next = this.fetchChats(provider, account).finally(() => this.listing.delete(account));
    this.listing.set(account, next);
    return next;
  }

  /** Chats of one account, newest conversation first, each with its last message as the preview. */
  private async fetchChats(provider: ProviderKind, account: string): Promise<Chat[]> {
    const base = route(provider, account);
    if (isAutomationKind(provider)) {
      // The list already carries previews and unread counts; it is at most 100 conversations, newest first.
      const chats = await messengerApi<MessengerChat[]>('GET', base + '?limit=100');
      return chats.map((chat) => toChat(account, provider, chat, chat.last_message ?? undefined, chat.unread ?? 0));
    }
    const chats = await messengerApi<MessengerChat[]>('GET', base + '?limit=200');
    // A Discord server can have hundreds of channels, and each preview is a request to Discord: fewer there.
    const latest = await Promise.all(chats.slice(0, provider === 'discord' ? 25 : 80).map((chat) =>
      messengerApi<MessengerMessage[]>('GET', base + '/' + encodeURIComponent(chat.id) + '/messages?limit=1')
        .then((list) => list[0])
        .catch(() => undefined),
    ));
    // Unread counters are kept by the engine (WhatsApp only): live messages since it started, cleared on read.
    const unread = provider === 'whatsapp'
      ? await messengerApi<Record<string, number>>('GET', '/whatsapp/accounts/' + encodeURIComponent(account) + '/unread').catch(() => ({} as Record<string, number>))
      : {};
    const rows = chats.map((chat, index) => ({ chat, last: latest[index] }));
    rows.sort((a, b) => (b.last?.timestamp ?? 0) - (a.last?.timestamp ?? 0));
    return rows.map(({ chat, last }) => toChat(account, provider, chat, last, unread[chat.id] ?? 0));
  }

  /** Pictures arrive after the list, newest conversation first, through the UI's own avatar event. */
  private fillChatAvatars(provider: ProviderKind, account: string, chats: Chat[]): void {
    if (provider !== 'whatsapp') return;
    // The list and the load ask together: one round of pictures is enough.
    const now = Date.now();
    if (now - (this.avatarsFilledAt.get(account) ?? 0) < 5_000) return;
    this.avatarsFilledAt.set(account, now);
    // The interface takes an avatar event only for a chat it already shows. Cached pictures answer at
    // once, so wait for the list to land, and say it again a little later for the ones that were slow.
    const announce = () => {
      for (const chat of chats) {
        const raw = chatKeys.get(keyOf(account, chat.id));
        if (!raw) continue;
        void fetchAvatar(provider, account, raw).then((url) => {
          if (url) this.emit('chat-avatar-updated', { chatId: chat.id, avatarPath: url, accountId: account });
        });
      }
    };
    setTimeout(announce, 400);
    setTimeout(announce, 3000);
    setTimeout(announce, 62_000);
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
      case 'get_chats': {
        const chats = await this.listChats(provider, account);
        this.fillChatAvatars(provider, account, chats);
        return chats;
      }

      case 'start_loading_chats': {
        const chats = await this.listChats(provider, account);
        this.fillChatAvatars(provider, account, chats);
        // Same stream the Telegram engine uses: one event per chat, then "done".
        setTimeout(() => {
          for (const chat of chats) this.emit('chat-loaded', { ...chat, accountId: account });
          this.emit('chats-loading-complete', { accountId: account, count: chats.length });
        }, 0);
        return null;
      }

      case 'get_messages': {
        const raw = await this.rawChatId(provider, account, a.chatId);
        // Only Discord and the social networks page back (the engine's offset is the id of the oldest message shown); the others give the first page only.
        let older = '';
        if (a.offsetId) {
          const before = provider === 'discord' || isAutomationKind(provider) ? messageKeys.get(account + ':' + a.offsetId) : undefined;
          if (!before) return [];
          older = '&offset=' + encodeURIComponent(before);
        }
        const limit = Math.min(Number(a.limit) || 50, 200);
        const list = await messengerApi<MessengerMessage[]>('GET', route(provider, account) + '/' + encodeURIComponent(raw) + '/messages?limit=' + limit + older);
        if (raw.endsWith('@g.us')) {
          // Who wrote what: wait briefly for the senders' pictures; slower ones show up on the next open.
          const senders = [...new Set(list.filter((m) => !m.outgoing && author(m)).map((m) => author(m) as string))].slice(0, 30);
          await Promise.race([
            Promise.all(senders.map((s) => fetchAvatar(provider, account, s))),
            new Promise((resume) => setTimeout(resume, 1500)),
          ]);
        }
        return list.map((m) => toMessage(account, m));
      }

      case 'send_message': {
        const raw = await this.rawChatId(provider, account, a.chatId);
        const sent = await messengerApi<MessengerMessage>('POST', route(provider, account) + '/' + encodeURIComponent(raw) + '/messages', a.public ? { text: a.text, public: true } : { text: a.text });
        return toMessage(account, { ...sent, chat_id: sent.chat_id || raw, outgoing: true });
      }

      case 'edit_message': {
        if (provider !== 'whatsapp') throw new Error('Editing is not available for ' + providerName(provider) + ' accounts yet');
        const raw = await this.rawChatId(provider, account, a.chatId);
        const message = messageKeys.get(account + ':' + a.messageId);
        if (!message) throw new Error('Message not found');
        await messengerApi('PUT', '/whatsapp/accounts/' + encodeURIComponent(account) + '/chats/' + encodeURIComponent(raw) + '/messages/' + encodeURIComponent(message), { text: a.text });
        return null;
      }

      case 'delete_messages': {
        if (provider !== 'whatsapp') throw new Error('Deleting is not available for ' + providerName(provider) + ' accounts yet');
        const raw = await this.rawChatId(provider, account, a.chatId);
        const messages = (a.messageIds as number[]).map((id) => messageKeys.get(account + ':' + id));
        if (messages.some((m) => !m)) throw new Error('Message not found');
        await messengerApi('POST', '/whatsapp/accounts/' + encodeURIComponent(account) + '/chats/' + encodeURIComponent(raw) + '/messages/delete', { messageIds: messages });
        return { deleted: messages.length };
      }

      case 'logout':
        await messengerApi('DELETE', '/' + provider + '/accounts/' + encodeURIComponent(account));
        return null;

      case 'download_media': {
        if (provider !== 'whatsapp') throw new Error('Attachments are not available for ' + providerName(provider) + ' accounts yet');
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

      case 'mark_messages_read': {
        if (provider !== 'whatsapp') return null;
        const raw = chatKeys.get(keyOf(account, a.chatId));
        if (raw) await messengerApi('POST', '/whatsapp/accounts/' + encodeURIComponent(account) + '/chats/' + encodeURIComponent(raw) + '/read').catch(() => undefined);
        return null;
      }

      // Telegram-only lookups the interface makes for any account: nothing to show.
      case 'get_my_avatar':
        // The linked WhatsApp number's own picture for the account circle.
        return fetchAvatar(provider, account, 'me');
      case 'get_user_photos':
      case 'get_forum_topics':
      case 'get_contacts':
      case 'search_messages':
      case 'search_all_messages':
      case 'global_search':
        return [];

      default:
        throw new Error("'" + command + "' is not available for " + providerName(provider) + ' accounts yet');
    }
  }
}
