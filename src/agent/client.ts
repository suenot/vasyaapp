// Client of the local vasya-agent service (the agent dock): status, terminal sessions, the screen focus and the
// stream of UI commands the agent sends. Every call carries the owner's vasya-server token; the service checks it
// against vasya-server and never sees a password. Browser build only: the desktop window has no agent service yet.
import { getServerConfig, getTransportMode } from '../transport';

/**
 * Loopback address of vasya-agent on the page's own loopback name: vasya-agent refuses cross-site requests, and
 * localhost and 127.0.0.1 are different sites. VITE_VASYA_AGENT_URL overrides it at build time.
 */
export function agentBaseUrl(pageHost: string | undefined, override?: string): string {
  if (override) return override.replace(/\/+$/, '');
  // The local install under its own name (https://vasyapp.local): its web server passes this port to vasya-agent.
  if (pageHost?.endsWith('.local')) return 'https://' + pageHost + ':8796';
  return 'http://' + (pageHost === 'localhost' ? 'localhost' : '127.0.0.1') + ':8792';
}

export const AGENT_URL = agentBaseUrl(
  typeof location === 'undefined' ? undefined : location.hostname,
  import.meta.env.VITE_VASYA_AGENT_URL ? String(import.meta.env.VITE_VASYA_AGENT_URL) : undefined,
);

export type PresetId = 'claude' | 'codex';

export interface AgentPreset {
  id: PresetId;
  label: string;
  available: boolean;
  /** The owner's policy lets this agent start. Absent on vasya-agent before 0.3.0: treat as on. */
  enabled?: boolean;
}

/** read: look at chats; send: read and send messages. Edit, delete and forward are never granted. */
export type AccessLevel = 'read' | 'send';

/** The owner's rules for the dock's agents (vasya-agent 0.3.0). */
export interface AgentPolicy {
  presets: Record<PresetId, boolean>;
  level: AccessLevel;
  /** Null: every account. */
  accountIds: string[] | null;
  /** Null: the session key never expires. */
  ttlHours: number | null;
}

export interface AgentSession {
  id: string;
  preset: PresetId;
  createdAt: number;
  alive: boolean;
  exitCode: number | null;
  viewers: number;
}

export interface AgentStatus {
  version: string;
  presets: AgentPreset[];
  sessions: AgentSession[];
  uiViewers: number;
  focus: string;
  vasyaTools: boolean;
  policy?: AgentPolicy;
}

/** What is on screen, as vasya-agent's PUT /api/v1/focus takes it. */
export interface AgentFocus {
  accountId: string | null;
  accountLabel: string | null;
  provider: string | null;
  chatId: number | null;
  providerChatId: string | null;
  chatTitle: string | null;
  topicId: number | null;
  topicTitle: string | null;
  /** An agent page shown instead of the chats. */
  pageId: string | null;
  pageTitle: string | null;
  visible: boolean;
}

/** A command from the agent: show this account, chat or topic. */
export interface OpenCommand {
  op: 'open';
  accountId?: string;
  chatId?: number;
  providerChatId?: string;
  topicId?: number;
}

/** A command from the agent: show one of its pages. */
export interface PageCommand {
  op: 'page';
  id: string;
}

export type UiCommand = OpenCommand | PageCommand;

/** One of the agent's pages in the rail (vasya-agent 0.4.0). */
export interface AgentPage {
  id: string;
  title: string;
  /** An emoji or one or two letters. */
  icon: string;
  /** An account id or a folder name the page belongs with; empty for none. */
  group: string;
  rev: string;
  updatedAt: number;
}

export const PAGE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** status 0: the service did not answer (not running). */
export class AgentError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = 'AgentError';
  }
}

/** The owner's vasya-server token, or null when the dock cannot work here (desktop window, not signed in). */
export function agentToken(): string | null {
  if (typeof window === 'undefined' || '__TAURI_INTERNALS__' in window) return null;
  if (getTransportMode() !== 'remote') return null;
  return getServerConfig()?.token || null;
}

async function call<T>(method: string, path: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  const token = agentToken();
  if (!token) throw new AgentError(401, 'no_token');
  const headers: Record<string, string> = { Authorization: 'Bearer ' + token };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(AGENT_URL + path, {
      ...init,
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new AgentError(0, 'offline');
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: unknown } | null;
    throw new AgentError(res.status, typeof err?.error === 'string' ? err.error : 'http_' + res.status);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

export const agentApi = {
  status: () => call<AgentStatus>('GET', '/api/v1/status'),
  policy: () => call<AgentPolicy>('GET', '/api/v1/policy'),
  setPolicy: (policy: AgentPolicy) => call<AgentPolicy>('PUT', '/api/v1/policy', policy),
  putFocus: (focus: AgentFocus, keepalive = false) => call<null>('PUT', '/api/v1/focus', focus, { keepalive }),
  /** The newest live session of this preset, started when there is none. */
  ensure: (preset: PresetId) =>
    call<{ session: AgentSession; created: boolean }>('POST', '/api/v1/terminal/ensure', { preset }),
  /** Always a new session (the old one keeps running until it exits or is closed). */
  create: (preset: PresetId) =>
    call<{ session: AgentSession; created: boolean }>('POST', '/api/v1/terminal/sessions', { preset }),
  close: (id: string) => call<null>('DELETE', '/api/v1/terminal/sessions/' + encodeURIComponent(id)),
  /** A single-use ticket that opens the terminal socket for 30 s. */
  /** The agent's pages; an older vasya-agent without pages answers 404. */
  pages: () => call<{ pages: AgentPage[] }>('GET', '/api/v1/pages'),
  page: (id: string) => call<{ page: AgentPage; html: string }>('GET', '/api/v1/pages/' + encodeURIComponent(id)),
  ticket: (sessionId: string) =>
    call<{ ticket: string; expiresInSec: number }>('POST', '/api/v1/terminal/tickets', { sessionId }),
};

export const terminalSocketUrl = () => AGENT_URL.replace(/^http/, 'ws') + '/terminal';

/** One server-sent event block: its `event` name and joined `data` lines; null for a comment or an empty block. */
export function parseSseBlock(block: string): { event: string; data: string } | null {
  let event = 'message';
  const data: string[] = [];
  for (const raw of block.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (!line || line.startsWith(':')) continue;
    const at = line.indexOf(':');
    const field = at < 0 ? line : line.slice(0, at);
    let value = at < 0 ? '' : line.slice(at + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  return data.length ? { event, data: data.join('\n') } : null;
}

const ACCOUNT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const int = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v);

/** Strict parse of a command; anything else is dropped. */
export function parseUiCommand(data: string): UiCommand | null {
  let v: unknown;
  try {
    v = JSON.parse(data);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const c = v as Record<string, unknown>;
  if (c.op === 'page') return typeof c.id === 'string' && PAGE_ID.test(c.id) ? { op: 'page', id: c.id } : null;
  if (c.op !== 'open') return null;
  const cmd: OpenCommand = { op: 'open' };
  if (c.accountId !== undefined) {
    if (typeof c.accountId !== 'string' || !ACCOUNT_ID.test(c.accountId)) return null;
    cmd.accountId = c.accountId;
  }
  if (c.chatId !== undefined) {
    if (!int(c.chatId)) return null;
    cmd.chatId = c.chatId as number;
  }
  if (c.providerChatId !== undefined) {
    if (typeof c.providerChatId !== 'string' || !c.providerChatId || c.providerChatId.length > 256) return null;
    cmd.providerChatId = c.providerChatId;
  }
  if (c.topicId !== undefined) {
    if (!int(c.topicId)) return null;
    cmd.topicId = c.topicId as number;
  }
  return cmd;
}

/** The page list of a "pages" event; null when it is not one. */
export function parsePages(data: string): AgentPage[] | null {
  let v: unknown;
  try {
    v = JSON.parse(data);
  } catch {
    return null;
  }
  const list = (v as { pages?: unknown } | null)?.pages;
  if (!Array.isArray(list)) return null;
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
  return list.flatMap((p): AgentPage[] => {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !PAGE_ID.test(p.id)) return [];
    const title = str(p.title, 80) || p.id;
    return [{
      id: p.id,
      title,
      icon: str(p.icon, 16) || title.charAt(0).toUpperCase(),
      group: str(p.group, 80),
      rev: str(p.rev, 40),
      updatedAt: typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : 0,
    }];
  });
}

/**
 * Follows the agent's UI commands until `signal` aborts or the stream ends. `onOpen` runs once the service
 * accepted the stream. Throws AgentError when the service is down or refuses the token.
 */
export async function followCommands(
  onCommand: (cmd: UiCommand) => void,
  onOpen: () => void,
  signal: AbortSignal,
  onPages?: (pages: AgentPage[]) => void,
): Promise<void> {
  const token = agentToken();
  if (!token) throw new AgentError(401, 'no_token');
  let res: Response;
  try {
    res = await fetch(AGENT_URL + '/api/v1/ui/stream', {
      headers: { Authorization: 'Bearer ' + token, Accept: 'text/event-stream' },
      signal,
    });
  } catch (e) {
    if (signal.aborted) return;
    throw new AgentError(0, 'offline');
  }
  if (!res.ok || !res.body) throw new AgentError(res.status, 'http_' + res.status);
  onOpen();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buf += value;
      let end: number;
      while ((end = buf.indexOf('\n\n')) >= 0) {
        const ev = parseSseBlock(buf.slice(0, end));
        buf = buf.slice(end + 2);
        if (ev?.event === 'pages') {
          const pages = parsePages(ev.data);
          if (pages) onPages?.(pages);
          continue;
        }
        if (ev?.event !== 'command') continue;
        const cmd = parseUiCommand(ev.data);
        if (cmd) onCommand(cmd);
      }
    }
  } catch (e) {
    if (signal.aborted) return;
    throw new AgentError(0, 'offline');
  } finally {
    reader.releaseLock();
  }
}
