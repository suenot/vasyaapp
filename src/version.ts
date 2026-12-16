// The app version has one source, package.json; Vite inlines only this field.
import { version } from '../package.json';
import { getServerConfig, getTransportMode } from './transport';

export const APP_VERSION: string = version;

/** Version of the vasya-server this client talks to; null in the embedded engine or when the server does not report one. */
export async function fetchServerVersion(): Promise<string | null> {
  const cfg = getTransportMode() === 'remote' ? getServerConfig() : null;
  if (!cfg) return null;
  try {
    const res = await fetch(cfg.baseUrl + '/api/v1/health');
    const body = (await res.json()) as { version?: unknown } | null;
    return typeof body?.version === 'string' ? body.version : null;
  } catch {
    return null;
  }
}
