// Which keys the dock's terminal keeps from the program it runs. Pure, so scripts/agent.test.mjs covers it.

/** What Claude Code reads as "new line, do not submit" (ESC CR). */
export const SHIFT_ENTER = '\x1b\r';

type Key = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** Ctrl+` alone: the dock toggle (the VS Code chord). */
export const isToggleChord = (e: Key): boolean =>
  e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.code === 'Backquote' || e.key === '`');

/**
 * Where a key goes: `app` bubbles to the page (the toggle chord, so it works while the terminal has focus),
 * `newline` sends SHIFT_ENTER, `program` is the terminal's as usual (Escape included).
 */
export function keyRoute(e: Key): 'app' | 'newline' | 'program' {
  if (isToggleChord(e)) return 'app';
  if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) return 'newline';
  return 'program';
}

/**
 * How long a lone Enter waits after a chunk of text. A CLI such as Claude Code reads several characters that
 * arrive at once (a paste, dictation) as a paste, and an Enter inside that window as a new line, not a submit.
 */
export const ENTER_SETTLE_MS = 250;

/**
 * The terminal's input path: `send` gets every chunk in order; a lone CR that follows a chunk of two or more
 * characters (not an escape sequence) by less than ENTER_SETTLE_MS is held until that time has passed, and
 * whatever arrives meanwhile queues behind it. Single typed keys are never held.
 */
export function enterPacer(
  send: (d: string) => void,
  now: () => number = () => performance.now(),
  later: (fn: () => void, ms: number) => void = (fn, ms) => void setTimeout(fn, ms),
): (d: string) => void {
  let chunkAt = Number.NEGATIVE_INFINITY;
  let held: string[] | null = null;
  return (d) => {
    if (held) return void held.push(d);
    const since = now() - chunkAt;
    if (d === '\r' && since < ENTER_SETTLE_MS) {
      held = [d];
      later(() => {
        const queue = held ?? [];
        held = null;
        for (const x of queue) send(x);
      }, ENTER_SETTLE_MS - since);
      return;
    }
    if (d.length > 1 && !d.startsWith('\x1b')) chunkAt = now();
    send(d);
  };
}
