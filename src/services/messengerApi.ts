// Reaches the messenger routes (WhatsApp, email, ...) of the engine.
// Remote mode: the configured server. Desktop mode: the app's own local API
// server (the same one Claude Code connects to); it is started on first use.
import { getServerConfig, getTransportMode, HttpError } from '../transport';
import { useSettingsStore } from '../store/settingsStore';

export interface MessengerEndpoint { base: string; token: string }

async function endpoint(): Promise<MessengerEndpoint> {
  if (getTransportMode() === 'remote') {
    const config = getServerConfig();
    if (!config) throw new Error('Connect to a server first.');
    return { base: `${config.baseUrl.replace(/\/+$/, '')}/api/v1`, token: config.token };
  }
  let settings = useSettingsStore.getState();
  if (!settings.localApiRunning || !settings.localApiToken) {
    await settings.startLocalApi();
    settings = useSettingsStore.getState();
  }
  if (!settings.localApiRunning || !settings.localApiToken) {
    throw new Error(settings.localApiError ?? 'The local API server did not start.');
  }
  return { base: `http://127.0.0.1:${settings.localApiPort}/api/v1`, token: settings.localApiToken };
}

export async function messengerApi<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { base, token } = await endpoint();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) {
    let message = text;
    try { message = JSON.parse(text).error ?? text; } catch { /* plain text */ }
    throw new HttpError(response.status, message || `HTTP ${response.status}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

/** Send raw bytes to a messenger route (a file to send); the answer is JSON. */
export async function messengerUpload<T>(path: string, bytes: Uint8Array, headers: Record<string, string>): Promise<T> {
  const { base, token } = await endpoint();
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, ...headers }, body: bytes as unknown as BodyInit });
  const text = await response.text();
  if (!response.ok) {
    let message = text;
    try { message = JSON.parse(text).error ?? text; } catch { /* plain text */ }
    throw new Error(message || `HTTP ${response.status}`);
  }
  return JSON.parse(text) as T;
}

/** Send a form with files; the browser streams them and sets the content type with its boundary. */
export async function messengerForm<T>(path: string, form: FormData): Promise<T> {
  const { base, token } = await endpoint();
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  const text = await response.text();
  if (!response.ok) {
    let message = text;
    try { message = JSON.parse(text).error ?? text; } catch { /* plain text */ }
    throw new HttpError(response.status, message || `HTTP ${response.status}`);
  }
  return JSON.parse(text) as T;
}

/** Raw bytes from a messenger route (attachments). */
export async function messengerBlob(path: string): Promise<Blob> {
  const { base, token } = await endpoint();
  const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(response.status === 404 ? 'Attachment is not available' : `HTTP ${response.status}`);
  return response.blob();
}

export type WhatsAppKind = 'import' | 'cloud' | 'personal';
export interface WhatsAppAccount { account_id: string; label: string; kind: WhatsAppKind; chats: number; webhook_path?: string }
/** `via`: how the mailbox was added; engines before 0.20 leave it out. */
export interface EmailAccount { account_id: string; email: string; via?: 'password' | 'google' | 'mail_app' }
/** Ways to add a mailbox without its password that work on this engine. */
export interface EmailOptions { mail_app: boolean; google: boolean }
/** `connected`: already added to Vasya. */
export interface MailAppAccount { id: string; name: string; email: string; connected: boolean }
export type GoogleSignInState = { status: 'waiting' } | { status: 'done'; account_id: string; email: string } | { status: 'failed'; error: string }
/** `gateway`: "ready", "connecting", "closed 4014" (Message Content Intent is off), "closed 4004" (token rejected), "error" or "off". */
export interface DiscordAccount { account_id: string; bot_id: string; bot_name: string; gateway: string; watch: string[] }
export type DiscordReason = 'dm' | 'mention' | 'reply' | 'question';
/** A message that still waits for an answer from the bot. */
export interface DiscordWaiting { chat_id: string; message_id: string; author: string; text: string; timestamp: number; reason: DiscordReason }
export type AutomationStatus = 'signing_in' | 'starting' | 'ready' | 'signed_out' | 'error';
/** An account of a network read through its `<network>-automation` service (automationNetworks.ts). `name` and `handle` stay empty until the first sign-in is finished. */
export interface AutomationAccount { account_id: string; name: string; handle: string; status: AutomationStatus; error?: { code: string; message: string } | null }
/** `phone` ("+<digits>"): the contact's number when the id does not carry it (a WhatsApp hidden @lid chat). `unread` and `last_message` come where the network's own list has them (automationNetworks.ts). */
export interface MessengerChat { id: string; title: string; username?: string | null; phone?: string | null; unread?: number | null; last_message?: MessengerMessage | null }
export interface MessengerMedia { kind: string; mime?: string | null; name?: string | null; size?: number | null }
export interface MessengerMessage { id: string; chat_id: string; text: string; timestamp: number; sender?: string | null; sender_id?: string | null; outgoing?: boolean; media?: MessengerMedia | null }
/** `phone` ("+<digits>") comes only while connected, from engines that report it. */
export interface Pairing { state: string; qr?: string | null; phone?: string | null }
