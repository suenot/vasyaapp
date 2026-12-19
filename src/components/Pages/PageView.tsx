// One of the agent's pages, drawn in place of the chat list and chat. The page is the agent's HTML in a
// sandboxed frame with no access to the app (its own opaque origin): it can run scripts and charts, open links
// in a new tab and ask the app to open a chat. A new version loads behind the shown one and replaces it when
// ready, at the same scroll position, so a live edit does not blink.
import { createEffect, createSignal, onCleanup, Show } from 'solid-js';
import { agentApi, parseUiCommand, type AgentPage, type OpenCommand } from '../../agent/client';
import { pageById } from '../../agent/pages';
import { composePage } from '../../agent/pageDoc';
import './PageView.css';

interface PageViewProps {
  id: string;
  /** The page asked to open a chat. */
  onOpenChat: (cmd: OpenCommand) => void;
  /** The page is gone (deleted, or never was). */
  onMissing: () => void;
}

/** The app theme's tokens under the short names pages use. */
const TOKENS: [string, string, string][] = [
  ['--bg', '--bg-primary', '#1a1817'],
  ['--surface', '--bg-secondary', '#221f1e'],
  ['--surface-2', '--bg-tertiary', '#2d2826'],
  ['--text', '--text-primary', '#edebe8'],
  ['--muted', '--text-secondary', '#a6a09c'],
  ['--faint', '--text-tertiary', '#6e6966'],
  ['--accent', '--accent-color', '#da7756'],
  ['--border', '--border-color', '#36322f'],
  ['--font', '--font-family', 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'],
];

const isDark = (color: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return true;
  const n = parseInt(m[1], 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 < 0.5;
};

function themeCss(): string {
  const style = getComputedStyle(document.documentElement);
  const vars = TOKENS.map(([short, long, fallback]) => `${short}:${(style.getPropertyValue(long).trim() || fallback).replace(/[<>{};]/g, '')};`);
  const dark = isDark(style.getPropertyValue('--bg-primary') || '#1a1817');
  vars.push(dark ? '--good:#5cc98a;--warn:#e5b85c;--bad:#ec6a5e;color-scheme:dark;' : '--good:#2e9a5a;--warn:#b07a00;--bad:#cc3d32;color-scheme:light;');
  return ':root{' + vars.join('') + '}';
}

const SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals';

export const PageView = (props: PageViewProps) => {
  let box: HTMLDivElement | undefined;
  let front: HTMLIFrameElement | null = null;
  let back: HTMLIFrameElement | null = null;
  let shownRev = '';
  let shownId = '';
  let scroll = 0;
  let seq = 0;
  const [meta, setMeta] = createSignal<AgentPage | null>(null);
  const [fresh, setFresh] = createSignal(false);

  const frame = () => {
    const el = document.createElement('iframe');
    el.className = 'page-frame';
    el.setAttribute('sandbox', SANDBOX);
    el.setAttribute('referrerpolicy', 'no-referrer');
    el.title = '';
    return el;
  };

  const show = (html: string, page: AgentPage, sameId: boolean) => {
    if (!box) return;
    if (!sameId) scroll = 0;
    const next = back ?? frame();
    back = null;
    next.classList.remove('front');
    if (!next.isConnected) box.append(next);
    next.title = page.title;
    next.onload = () => {
      next.onload = null;
      next.classList.add('front');
      const old = front;
      front = next;
      if (old) {
        old.classList.remove('front');
        // Keep the old frame as the next back buffer, emptied so it stops its scripts.
        old.srcdoc = '';
        back = old;
      }
    };
    next.srcdoc = composePage(html, themeCss(), scroll);
  };

  const load = async () => {
    const id = props.id;
    const want = pageById(id)?.rev;
    if (id === shownId && want && want === shownRev) return;
    const my = ++seq;
    try {
      const { page, html } = await agentApi.page(id);
      if (my !== seq || id !== props.id) return;
      const sameId = id === shownId;
      const changed = sameId && page.rev !== shownRev;
      shownId = id;
      shownRev = page.rev;
      setMeta(page);
      show(html, page, sameId);
      if (changed) {
        setFresh(true);
        setTimeout(() => setFresh(false), 1600);
      }
    } catch (e) {
      if (my !== seq) return;
      if ((e as { status?: number })?.status === 404) props.onMissing();
    }
  };

  // The page to show, and every new version of it the agent reports.
  createEffect(
    () => props.id + '|' + (pageById(props.id)?.rev ?? ''),
    () => void load(),
  );

  {
    const onMessage = (e: MessageEvent) => {
      if (!front || e.source !== front.contentWindow) return;
      const data = e.data as { vasyaPage?: unknown; type?: unknown; y?: unknown; target?: unknown } | null;
      if (!data || data.vasyaPage !== 1) return;
      if (data.type === 'scroll' && typeof data.y === 'number' && Number.isFinite(data.y)) scroll = data.y;
      else if (data.type === 'open' && data.target && typeof data.target === 'object') {
        const cmd = parseUiCommand(JSON.stringify({ ...(data.target as object), op: 'open' }));
        if (cmd?.op === 'open' && (cmd.chatId !== undefined || cmd.providerChatId !== undefined || cmd.accountId)) props.onOpenChat(cmd);
      }
    };
    window.addEventListener('message', onMessage);
    onCleanup(() => window.removeEventListener('message', onMessage));
  }

  const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <section class="page-pane" aria-label={meta()?.title ?? ''}>
      <div class="page-frames" ref={(el) => (box = el)} />
      <Show when={meta()}>
        {(m) => (
          <div class={`page-stamp${fresh() ? ' fresh' : ''}`} title={new Date(m().updatedAt).toLocaleString()}>
            <span class="page-stamp-dot" aria-hidden="true" />
            {time(m().updatedAt)}
          </div>
        )}
      </Show>
    </section>
  );
};
