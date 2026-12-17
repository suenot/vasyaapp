// The dock's xterm.js 6 terminal (DOM renderer), loaded on first use so the chat never pays for it.
import type { ITheme, Terminal } from '@xterm/xterm';
import { enterPacer, keyRoute, SHIFT_ENTER } from '../../agent/keys';

export interface TerminalHandle {
  write(bytes: Uint8Array): void;
  reset(): void;
  focus(): void;
  size(): { cols: number; rows: number };
  dispose(): void;
}

export interface TerminalCallbacks {
  /** Keystrokes, pastes and mouse reports, as bytes for the program. */
  onInput(bytes: Uint8Array<ArrayBuffer>): void;
  /** The grid changed size (reported once per distinct size). */
  onSize(size: { cols: number; rows: number }): void;
  /** The accessible name of the input xterm types into. */
  label: string;
}

const FONT = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';
/** Frames to wait for a box that can be measured (hidden, or fonts not ready) before waiting for the next resize. */
const FIT_TRIES = 40;
const encoder = new TextEncoder();
const NO_AUTOFILL: ReadonlyArray<readonly [string, string]> = [
  ['autocomplete', 'off'],
  ['autocorrect', 'off'],
  ['autocapitalize', 'off'],
  ['spellcheck', 'false'],
  ['data-form-type', 'other'],
  ['data-1p-ignore', 'true'],
  ['data-lpignore', 'true'],
  ['data-bwignore', 'true'],
];
/** xterm's onBinary is a byte string (non-UTF-8 mouse reports): one char per byte. */
const bytesOf = (binary: string) => Uint8Array.from(binary, (c) => c.charCodeAt(0) & 0xff);

const DARK_ANSI: ITheme = {
  black: '#3b3735', red: '#e5716b', green: '#8cc47a', yellow: '#e5c07b',
  blue: '#6cb0e6', magenta: '#c792ea', cyan: '#5fc4c4', white: '#d4d0cc',
  brightBlack: '#6e6966', brightRed: '#f08c86', brightGreen: '#a6d995', brightYellow: '#f0d08c',
  brightBlue: '#8cc4f0', brightMagenta: '#d9a6f2', brightCyan: '#80d9d9', brightWhite: '#f5f3f0',
};
const LIGHT_ANSI: ITheme = {
  black: '#1c1a1a', red: '#c4382f', green: '#3c7a2e', yellow: '#8a6400',
  blue: '#2a62b8', magenta: '#9440a8', cyan: '#1d7a7a', white: '#8a8480',
  brightBlack: '#5c5855', brightRed: '#d9534a', brightGreen: '#4d9440', brightYellow: '#a67c00',
  brightBlue: '#3d7ad6', brightMagenta: '#a855c2', brightCyan: '#2a9494', brightWhite: '#a69c94',
};

const rgb = (color: string): [number, number, number] | null => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
};

/** The terminal's colours from the app theme's tokens (read from the element, so a theme switch is read again). */
export function readTheme(el: Element): ITheme {
  const style = getComputedStyle(el);
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const background = token('--bg-primary', '#1a1817');
  const foreground = token('--text-primary', '#edebe8');
  const accent = token('--accent-color', '#da7756');
  const bg = rgb(background);
  const dark = !bg || (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 < 0.5;
  const ac = rgb(accent);
  return {
    background,
    foreground,
    cursor: accent,
    cursorAccent: background,
    selectionBackground: ac ? `rgba(${ac[0]}, ${ac[1]}, ${ac[2]}, 0.35)` : undefined,
    ...(dark ? DARK_ANSI : LIGHT_ANSI),
  };
}

async function load() {
  const [xterm, fit, unicode, links] = await Promise.all([
    import('@xterm/xterm'),
    import('@xterm/addon-fit'),
    import('@xterm/addon-unicode11'),
    import('@xterm/addon-web-links'),
    import('@xterm/xterm/css/xterm.css'),
  ]);
  return { Terminal: xterm.Terminal, FitAddon: fit.FitAddon, Unicode11Addon: unicode.Unicode11Addon, WebLinksAddon: links.WebLinksAddon };
}

/** Links open in a new tab, http(s) only: the program's output never navigates this page. */
const openLink = (_e: MouseEvent, uri: string) => {
  if (/^https?:\/\//i.test(uri)) window.open(uri, '_blank', 'noopener,noreferrer');
};

/**
 * Creates the terminal in `el`. It fits its box on the next frame after every resize, reports a size only
 * when the grid changed, follows the app theme, keeps Ctrl+` for the page (the dock toggle) and sends
 * Shift+Enter as a new line.
 */
export async function mountTerminal(el: HTMLElement, cb: TerminalCallbacks): Promise<TerminalHandle> {
  const x = await load();
  await document.fonts.ready;
  const t: Terminal = new x.Terminal({
    // term.unicode (the unicode11 widths Claude Code's frame needs for emoji and CJK) is a proposed API.
    allowProposedApi: true,
    cursorBlink: true,
    fontFamily: FONT,
    fontSize: 13,
    lineHeight: 1.2,
    scrollback: 5000,
    theme: readTheme(el),
    linkHandler: { activate: openLink },
  });
  const fit = new x.FitAddon();
  t.loadAddon(fit);
  t.loadAddon(new x.Unicode11Addon());
  t.unicode.activeVersion = '11';
  t.loadAddon(new x.WebLinksAddon(openLink));
  t.attachCustomKeyEventHandler((e) => {
    const route = keyRoute(e);
    if (route === 'program') return true;
    if (route === 'newline') {
      e.preventDefault();
      if (e.type === 'keydown') cb.onInput(encoder.encode(SHIFT_ENTER));
    }
    return false;
  });
  t.onData(enterPacer((d) => cb.onInput(encoder.encode(d))));
  t.onBinary((d) => cb.onInput(bytesOf(d)));
  t.open(el);
  if (t.textarea) {
    t.textarea.setAttribute('aria-label', cb.label);
    for (const [k, v] of NO_AUTOFILL) t.textarea.setAttribute(k, v);
  }

  let frame = 0;
  let last = '';
  const measure = (tries: number) => {
    frame = 0;
    const d = fit.proposeDimensions();
    if (!d || !(d.cols > 0) || !(d.rows > 0)) {
      if (tries > 0 && el.getClientRects().length > 0) frame = requestAnimationFrame(() => measure(tries - 1));
      return;
    }
    fit.fit();
    const size = `${t.cols}x${t.rows}`;
    if (size === last) return;
    last = size;
    cb.onSize({ cols: t.cols, rows: t.rows });
  };
  const observer = new ResizeObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => measure(FIT_TRIES));
  });
  observer.observe(el);
  let lastTheme = '';
  const applyTheme = () => {
    const theme = readTheme(el);
    const key = JSON.stringify(theme);
    if (key === lastTheme) return;
    lastTheme = key;
    t.options.theme = theme;
  };
  const themeWatch = new MutationObserver(applyTheme);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
  applyTheme();
  measure(FIT_TRIES);

  return {
    write: (bytes) => t.write(bytes),
    reset: () => {
      t.reset();
      last = '';
      measure(FIT_TRIES);
    },
    focus: () => t.focus(),
    size: () => ({ cols: t.cols, rows: t.rows }),
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      themeWatch.disconnect();
      t.dispose();
    },
  };
}
