// Settings > AI agents: the pure parts (key summaries, account choice) and the calls to vasya-server's agent keys.
// An agent key is issued by the owner's own session; the secret is returned once, when the key is created.
import { getServerConfig } from '../transport';
import type { AccessLevel } from './client';

/** Lifetimes the policy accepts, in hours (vasya-agent's TTL_CHOICES). */
export const TTL_CHOICES = [1, 4, 12, 24, 72, 168, null] as const;

const READ_SCOPES = ['accounts:read', 'chats:read', 'messages:read', 'folders:read'];

/** The scopes of a read or a send key; the same sets vasya-agent hands to a dock session. */
export const scopesFor = (level: AccessLevel): string[] => (level === 'send' ? [...READ_SCOPES, 'messages:send'] : [...READ_SCOPES]);

export interface AgentKeyInfo {
  id: string;
  name: string;
  scopes: string[];
  accountIds: string[] | null;
  createdAt: number;
  /** Unix seconds; null: never expires. */
  expiresAt: number | null;
  revoked: boolean;
}

/** What a key may do, in the owner's words: read, send, or something else (a key made by hand with other scopes). */
export function keyAccess(scopes: string[]): AccessLevel | 'custom' {
  const has = new Set(scopes);
  const extra = (level: AccessLevel) => scopes.length !== scopesFor(level).length || !scopesFor(level).every((s) => has.has(s));
  if (!extra('read')) return 'read';
  if (!extra('send')) return 'send';
  return 'custom';
}

/** Keys that still work: not revoked, not expired. Newest first. */
export function activeKeys(keys: AgentKeyInfo[], nowSecs: number): AgentKeyInfo[] {
  return keys
    .filter((k) => !k.revoked && (k.expiresAt === null || k.expiresAt > nowSecs))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Hours as the app shows them: under two days in hours, then in days. */
export function ttlParts(hours: number): { unit: 'h' | 'd'; n: number } {
  return hours >= 48 && hours % 24 === 0 ? { unit: 'd', n: hours / 24 } : { unit: 'h', n: hours };
}

/**
 * Tick or untick one account in the allowlist. null means every account: unticking one then means "all the others".
 * The result is null again once every account is ticked, and never an empty list (the caller keeps one ticked).
 */
export function toggleAccount(current: string[] | null, all: string[], id: string): string[] | null {
  const set = new Set(current ?? all);
  if (set.has(id)) {
    if (set.size === 1) return current;
    set.delete(id);
  } else {
    set.add(id);
  }
  const next = all.filter((a) => set.has(a));
  return next.length === all.length ? null : next;
}

function api(path: string, init: RequestInit = {}): Promise<Response> {
  const cfg = getServerConfig();
  if (!cfg) throw new Error('no_server');
  const headers: Record<string, string> = { Authorization: 'Bearer ' + cfg.token };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(cfg.baseUrl + '/api/v1' + path, { ...init, headers });
}

async function ok(res: Response): Promise<Response> {
  if (res.ok) return res;
  const err = (await res.json().catch(() => null)) as { error?: unknown } | null;
  throw new Error(typeof err?.error === 'string' ? err.error : 'HTTP ' + res.status);
}

export const agentKeys = {
  list: async (): Promise<AgentKeyInfo[]> => (await (await ok(await api('/agent-keys'))).json()) as AgentKeyInfo[],
  /** A key with no expiry; the secret is in the answer and nowhere else. */
  create: async (name: string, level: AccessLevel, accountIds: string[] | null): Promise<{ id: string; secret: string }> =>
    (await (
      await ok(
        await api('/agent-keys', {
          method: 'POST',
          body: JSON.stringify({ name, scopes: scopesFor(level), ...(accountIds ? { accountIds } : {}) }),
        }),
      )
    ).json()) as { id: string; secret: string },
  revoke: async (id: string): Promise<void> => void (await ok(await api('/agent-keys/' + encodeURIComponent(id), { method: 'DELETE' }))),
};
