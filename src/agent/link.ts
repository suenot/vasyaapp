// The page's side of the agent link: the screen focus goes to vasya-agent, the agent's UI commands come back.
// It runs only once the dock has been used in this browser, so a page that never opened the dock sends nothing.
import { createEffect, createSignal, onCleanup } from 'solid-js';
import { agentApi, followCommands, type AgentFocus, type AgentPage, type UiCommand } from './client';

export type FocusSource = Omit<AgentFocus, 'visible'>;

const USED_KEY = 'vasya-agent-dock-used';
export const FOCUS_DEBOUNCE_MS = 300;
export const FOCUS_HEARTBEAT_MS = 60_000;
const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 60_000;

const wasUsed = () => {
  try {
    return localStorage.getItem(USED_KEY) === '1';
  } catch {
    return false;
  }
};

export interface AgentLink {
  /** The command stream is open: the service runs and accepted the owner's token. */
  online: () => boolean;
  /** The dock was opened: start following (and remember it for the next visits). */
  markUsed: () => void;
  /** Follow for this visit without remembering it (the agent has pages to keep current). */
  follow: () => void;
}

/**
 * Call once in the layout's setup. `focus` is what is on screen; `apply` shows what a command names and
 * returns false when it names nothing this app has. The focus is sent 300 ms after a change, right after a
 * command (so the agent sees its command confirmed even when nothing moved), when the tab becomes visible and
 * every minute while it is. A hidden tab sends nothing: the agent follows the window the owner looks at.
 */
export function createAgentLink(opts: {
  focus: () => FocusSource;
  apply: (cmd: UiCommand) => boolean;
  onPages?: (pages: AgentPage[]) => void;
}): AgentLink {
  const [used, setUsed] = createSignal(wasUsed());
  const [online, setOnline] = createSignal(false);
  let last: FocusSource | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = () => {
    if (!last || !online() || document.visibilityState !== 'visible') return;
    void agentApi.putFocus({ ...last, visible: true }).catch(() => {});
  };
  const kick = () => {
    clearTimeout(timer);
    timer = setTimeout(send, FOCUS_DEBOUNCE_MS);
  };

  createEffect(opts.focus, (focus) => {
    last = focus;
    kick();
  });

  createEffect(used, (on) => {
    if (!on) return;
    const ctrl = new AbortController();
    void (async () => {
      let delay = RETRY_MIN_MS;
      while (!ctrl.signal.aborted) {
        try {
          await followCommands(
            (cmd) => {
              if (opts.apply(cmd)) kick();
            },
            () => {
              delay = RETRY_MIN_MS;
              setOnline(true);
              kick();
            },
            ctrl.signal,
            opts.onPages,
          );
        } catch {
          // The service is down or refused the token: try again later.
        }
        setOnline(false);
        if (ctrl.signal.aborted) return;
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay = Math.min(delay * 2, RETRY_MAX_MS);
      }
    })();
    return () => ctrl.abort();
  });

  const onVisible = () => {
    if (document.visibilityState === 'visible') kick();
  };
  document.addEventListener('visibilitychange', onVisible);
  const beat = setInterval(send, FOCUS_HEARTBEAT_MS);
  onCleanup(() => {
    clearTimeout(timer);
    clearInterval(beat);
    document.removeEventListener('visibilitychange', onVisible);
  });

  return {
    online,
    markUsed: () => {
      try {
        localStorage.setItem(USED_KEY, '1');
      } catch {
        // private mode: follow for this visit only
      }
      setUsed(true);
    },
    follow: () => setUsed(true),
  };
}
