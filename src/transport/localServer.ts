import { getServerConfig, setServerConfig } from './http';

/**
 * Local install: the web server that serves this page also hands over the address and token of
 * the vasya-server next to it (GET /local-config, answered to this origin only), so nobody has to
 * paste a token. A hosted build has no such endpoint and keeps the sign-in form.
 * A config the person chose for another server is left alone.
 */
export async function adoptLocalServer(): Promise<void> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const resp = await fetch('/local-config', { cache: 'no-store', credentials: 'same-origin', signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok || !(resp.headers.get('content-type') ?? '').includes('application/json')) return;
    const local = (await resp.json()) as { baseUrl?: unknown; token?: unknown };
    if (typeof local.baseUrl !== 'string' || typeof local.token !== 'string' || !local.token) return;
    const baseUrl = local.baseUrl.replace(/\/+$/, '');
    const current = getServerConfig();
    if (current && (current.baseUrl !== baseUrl || current.token === local.token)) return;
    setServerConfig({ baseUrl, token: local.token });
  } catch {
    // No local server config: the sign-in form stays.
  }
}
