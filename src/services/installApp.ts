import { createSignal } from 'solid-js';

/**
 * Installing the page as an app. A browser offers it only at an address it trusts. The local web server
 * (vasya-workspace deploy/local) knows whether its certificate is trusted and can ask macOS for it
 * (GET and POST /app-install), so nobody has to run a command. A hosted page has no such endpoint.
 */

/** What the local web server says about its named address. */
export interface LocalAddress {
  url: string;
  trusted: boolean;
  /** The macOS password window is open. */
  asking: boolean;
}

/** Not in the DOM typings: only Chromium browsers have it. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

/**
 * The next thing between this page and the installed app; null when there is nothing to offer.
 * trust: the certificate needs the Mac password. restart: it is trusted, but the running browser still refuses it.
 * move: this is the 127.0.0.1 address, the app belongs to the named one. prompt: the browser is ready.
 */
export type InstallStep = 'trust' | 'restart' | 'move' | 'prompt' | null;

export function installStep(s: {
  installed: boolean;
  /** The browser can install pages at all. */
  supported: boolean;
  local: LocalAddress | null;
  origin: string;
  /** The browser accepted the certificate of this page; null while unknown. */
  accepted: boolean | null;
  ready: boolean;
}): InstallStep {
  if (!s.supported) return null;
  // Also in the installed app: the certificate has to be renewed before it runs out.
  if (s.local && !s.local.trusted) return 'trust';
  if (s.installed) return null;
  if (s.local && s.origin !== s.local.url) return 'move';
  if (s.local && s.accepted === false) return 'restart';
  return s.ready ? 'prompt' : null;
}

const [promptEvent, setPromptEvent] = createSignal<InstallPromptEvent | null>(null);
const [local, setLocal] = createSignal<LocalAddress | null>(null);
const [accepted, setAccepted] = createSignal<boolean | null>(null);
const [installed, setInstalled] = createSignal(false);
export const appInstalled = installed;

const supported = () => typeof window !== 'undefined' && 'onbeforeinstallprompt' in window;

export const nextInstallStep = (): InstallStep =>
  installStep({
    installed: installed(),
    supported: supported(),
    local: local(),
    origin: window.location.origin,
    accepted: accepted(),
    ready: promptEvent() !== null,
  });

async function readLocal(): Promise<LocalAddress | null> {
  const res = await fetch('/app-install', { cache: 'no-store' });
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return null;
  const a = (await res.json()) as Partial<LocalAddress>;
  return typeof a.url === 'string' ? { url: a.url, trusted: a.trusted === true, asking: a.asking === true } : null;
}

/** A page opened past a certificate warning may not register a service worker; that is the one way to see it from here. */
async function certificateAccepted(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker.register('/certificate-check.js', { scope: '/certificate-check/' });
    await reg.unregister();
    return true;
  } catch {
    return false;
  }
}

/** Starts listening for the browser's offer; call once, early, because the event comes only once. */
export function startInstallApp(): () => void {
  if (!supported() || '__TAURI_INTERNALS__' in window) return () => {};
  if (window.matchMedia('(display-mode: standalone)').matches) setInstalled(true);
  const onPrompt = (e: Event) => setPromptEvent(e as InstallPromptEvent);
  const onInstalled = () => {
    setInstalled(true);
    setPromptEvent(null);
  };
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', onInstalled);
  void readLocal()
    .then(async (a) => {
      if (a?.trusted && a.url === window.location.origin) setAccepted(await certificateAccepted());
      setLocal(a);
    })
    .catch(() => {
      // No local web server: the browser's own offer is all there is.
    });
  return () => {
    window.removeEventListener('beforeinstallprompt', onPrompt);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

/** Opens the browser's own install dialog. The event works once; the browser sends a new one after a refusal. */
export async function promptInstall(): Promise<void> {
  const e = promptEvent();
  setPromptEvent(null);
  await e?.prompt();
}

/** The same page at the named address, with the view settings of this one. */
export function openNamedAddress(): void {
  window.location.assign('/move?new');
}

/** Asks macOS to trust the certificate and waits for the answer: true when it is trusted now. */
export async function trustAddress(pause = 1000): Promise<boolean> {
  const res = await fetch('/app-install', { method: 'POST' });
  if (!res.ok) return false;
  const until = Date.now() + 5 * 60_000;
  while (Date.now() < until) {
    await new Promise((done) => setTimeout(done, pause));
    // The web server restarts itself to load a renewed certificate, so a failed request only means "not yet".
    const now = await readLocal().catch(() => undefined);
    if (now === undefined) continue;
    if (now === null) return false;
    if (now.asking) continue;
    // Read again from a fresh page at the named address, so the old step does not flash here.
    if (!now.trusted) setLocal(now);
    return now.trusted;
  }
  return false;
}
