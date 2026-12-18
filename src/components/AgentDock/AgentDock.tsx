// The agent dock: Claude Code or Codex in a terminal on the right, run by the local vasya-agent service.
// The agent sees what is on screen (the header says what) and can open an account, chat or topic.
import { createEffect, createSignal, For, Match, onSettled, Show, Switch } from 'solid-js';
import { t } from '../../i18n';
import { agentApi, AgentError, type AgentPreset, type PresetId } from '../../agent/client';
import { TerminalSocket } from '../../agent/socket';
import { mountTerminal, type TerminalHandle } from './terminal';
import './AgentDock.css';

const WIDTH_KEY = 'vasya-agent-dock-width';
const PRESET_KEY = 'vasya-agent-preset';
export const DOCK_DEFAULT_WIDTH = 440;
const DOCK_MIN_WIDTH = 320;
/** The chat keeps at least this much room next to the dock. */
const CHAT_MIN_WIDTH = 360;
const RETRY_MAX_MS = 30_000;

export const clampDockWidth = (width: number, windowWidth = window.innerWidth) =>
  Math.round(Math.max(DOCK_MIN_WIDTH, Math.min(width, windowWidth - CHAT_MIN_WIDTH)));

const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // private mode: not remembered
    }
  },
};

type Phase = 'connecting' | 'live' | 'exited' | 'replaced' | 'offline' | 'refused' | 'none' | 'off' | 'error';

export interface DockSees {
  chat: string;
  account: string | null;
}

interface AgentDockProps {
  open: boolean;
  /** What the agent sees: the open chat (and topic) and its account; null when no chat is open. */
  sees: DockSees | null;
  /** The page's link to the agent is up (the focus reaches it). */
  linked: boolean;
  onClose: () => void;
}

export const AgentDock = (props: AgentDockProps) => {
  const [width, setWidth] = createSignal(clampDockWidth(Number(store.get(WIDTH_KEY)) || DOCK_DEFAULT_WIDTH));
  const [phase, setPhase] = createSignal<Phase>('connecting');
  const [presets, setPresets] = createSignal<AgentPreset[]>([]);
  const [preset, setPreset] = createSignal<PresetId>(store.get(PRESET_KEY) === 'codex' ? 'codex' : 'claude');
  const [errorCode, setErrorCode] = createSignal('');
  const available = () => presets().filter((p) => p.available && p.enabled !== false);

  let host!: HTMLDivElement;
  let term: TerminalHandle | null = null;
  let socket: TerminalSocket | null = null;
  let sessionId: string | null = null;
  let disposed = false;
  /** Each connect() bumps it; a stale async step sees a newer number and stops. */
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 1_000;
  let resolveTerm!: () => void;
  const termReady = new Promise<void>((resolve) => (resolveTerm = resolve));

  const fail = (e: unknown) => {
    if (e instanceof AgentError && e.status === 0) return setPhase('offline');
    // 401: the server session is not accepted. 403 (origin, cross-site) is a setup problem: show its code.
    if (e instanceof AgentError && e.status === 401) return setPhase('refused');
    setErrorCode(e instanceof AgentError ? e.code : String((e as Error)?.message ?? e));
    setPhase('error');
  };

  const onSocketClose = (code: number) => {
    socket = null;
    if (disposed) return;
    if (code === 4409) return setPhase('replaced');
    if (phase() === 'exited') return;
    // Too slow (4408), an expired ticket (4401), a restart of the service: attach again, slower each time.
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => void connect(), code === 4408 ? 0 : retryDelay);
    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
  };

  /** Attach to the newest live session of the chosen preset (or a new one when `fresh`). */
  const connect = async (fresh = false) => {
    const gen = ++attempt;
    clearTimeout(retryTimer);
    socket?.close();
    socket = null;
    setPhase('connecting');
    try {
      const status = await agentApi.status();
      if (gen !== attempt) return;
      setPresets(status.presets);
      const usable = status.presets.filter((p) => p.available && p.enabled !== false);
      if (!usable.length) return setPhase(status.presets.some((p) => p.available) ? 'off' : 'none');
      const id = usable.some((p) => p.id === preset()) ? preset() : usable[0].id;
      if (id !== preset()) setPreset(id);
      if (fresh && sessionId) await agentApi.close(sessionId).catch(() => {});
      const { session } = await agentApi.ensure(id);
      if (gen !== attempt) return;
      sessionId = session.id;
      await termReady;
      const { ticket } = await agentApi.ticket(session.id);
      if (gen !== attempt || disposed) return;
      term?.reset();
      const s = new TerminalSocket(ticket, {
        onBytes: (bytes) => term?.write(bytes),
        onReady: (info) => {
          retryDelay = 1_000;
          setPhase(info.alive ? 'live' : 'exited');
          if (props.open) term?.focus();
        },
        onExit: () => setPhase('exited'),
        onClose: (code) => {
          if (socket === s) onSocketClose(code);
        },
      });
      socket = s;
      if (term) {
        const size = term.size();
        s.resize(size.cols, size.rows);
      }
    } catch (e) {
      if (gen === attempt && !disposed) fail(e);
    }
  };

  const choosePreset = (id: PresetId) => {
    if (id === preset() && phase() === 'live') return;
    setPreset(id);
    store.set(PRESET_KEY, id);
    void connect();
  };

  onSettled(() => {
    void mountTerminal(host, {
      onInput: (bytes) => socket?.send(bytes),
      onSize: ({ cols, rows }) => socket?.resize(cols, rows),
      label: t('agent_terminal_input'),
    }).then(
      (handle) => {
        if (disposed) return handle.dispose();
        term = handle;
        resolveTerm();
      },
      (e) => {
        if (!disposed) fail(e);
      },
    );
    void connect();
    const onWindowResize = () => setWidth((w) => clampDockWidth(w));
    window.addEventListener('resize', onWindowResize);
    return () => {
      disposed = true;
      attempt++;
      clearTimeout(retryTimer);
      window.removeEventListener('resize', onWindowResize);
      socket?.close();
      term?.dispose();
    };
  });

  // Opening the dock puts the keyboard in the terminal.
  createEffect(
    () => props.open,
    (open) => {
      if (open) requestAnimationFrame(() => term?.focus());
    },
  );

  const startResize = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const startX = e.clientX;
    const startWidth = width();
    let next = startWidth;
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add('agent-dock-resizing');
    const move = (ev: PointerEvent) => {
      next = clampDockWidth(startWidth + (startX - ev.clientX));
      setWidth(next);
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      document.body.classList.remove('agent-dock-resizing');
      store.set(WIDTH_KEY, String(next));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };
  const resetWidth = () => {
    const w = clampDockWidth(DOCK_DEFAULT_WIDTH);
    setWidth(w);
    store.set(WIDTH_KEY, String(w));
  };
  const nudgeWidth = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const w = clampDockWidth(width() + (e.key === 'ArrowLeft' ? step : -step));
    setWidth(w);
    store.set(WIDTH_KEY, String(w));
  };

  return (
    <aside
      class={`agent-dock${props.open ? '' : ' closed'}`}
      style={{ '--agent-dock-width': `${width()}px` }}
      aria-label={t('agent_title')}
      aria-hidden={props.open ? undefined : 'true'}
    >
      <div
        class="agent-dock-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label={t('agent_resize_hint')}
        aria-valuenow={width()}
        tabindex="0"
        title={t('agent_resize_hint')}
        onPointerDown={startResize}
        onDblClick={resetWidth}
        onKeyDown={nudgeWidth}
      />
      <header class="agent-dock-header">
        <Show
          when={available().length > 1}
          fallback={<span class="agent-dock-name">{available()[0]?.label ?? t('agent_title')}</span>}
        >
          <div class="agent-dock-presets" role="tablist" aria-label={t('agent_title')}>
            <For each={available()}>
              {(p) => (
                <button
                  type="button"
                  role="tab"
                  class={`agent-dock-preset${p.id === preset() ? ' active' : ''}`}
                  aria-selected={p.id === preset() ? 'true' : 'false'}
                  onClick={() => choosePreset(p.id)}
                >
                  {p.label}
                </button>
              )}
            </For>
          </div>
        </Show>
        <div class="agent-dock-actions">
          <button type="button" class="icon-button" title={t('agent_restart')} onClick={() => void connect(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          </button>
          <button type="button" class="icon-button" title={`${t('close')} (Ctrl+\`)`} onClick={() => props.onClose()}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>
      <div class={`agent-dock-sees${props.linked ? ' linked' : ''}`} title={props.linked ? t('agent_linked') : t('agent_not_linked')}>
        <span class="agent-dock-sees-dot" aria-hidden="true" />
        <Show when={props.sees} fallback={<span class="agent-dock-sees-what">{t('agent_sees_nothing')}</span>}>
          {(sees) => (
            <>
              <span class="agent-dock-sees-label">{t('agent_sees')}</span>
              <span class="agent-dock-sees-what">{sees().chat}</span>
              <Show when={sees().account}>
                {(account) => <span class="agent-dock-sees-where">{account()}</span>}
              </Show>
            </>
          )}
        </Show>
      </div>
      <div class="agent-dock-body">
        <div class="agent-dock-terminal" ref={(el) => { host = el; }} />
        <Switch>
          <Match when={phase() === 'connecting'}>
            <div class="agent-dock-note">{t('agent_connecting')}</div>
          </Match>
          <Match when={phase() === 'offline'}>
            <div class="agent-dock-state">
              <p class="agent-dock-state-title">{t('agent_offline_title')}</p>
              <p>{t('agent_offline_body')}</p>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_retry')}</button>
            </div>
          </Match>
          <Match when={phase() === 'refused'}>
            <div class="agent-dock-state">
              <p>{t('agent_refused')}</p>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_retry')}</button>
            </div>
          </Match>
          <Match when={phase() === 'off'}>
            <div class="agent-dock-state">
              <p>{t('agents_dock_off')}</p>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_retry')}</button>
            </div>
          </Match>
          <Match when={phase() === 'none'}>
            <div class="agent-dock-state">
              <p>{t('agent_no_presets')}</p>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_retry')}</button>
            </div>
          </Match>
          <Match when={phase() === 'error'}>
            <div class="agent-dock-state">
              <p>{t('agent_error', { error: errorCode() })}</p>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_retry')}</button>
            </div>
          </Match>
          <Match when={phase() === 'replaced'}>
            <div class="agent-dock-state">
              <p>{t('agent_replaced')}</p>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_take_over')}</button>
            </div>
          </Match>
          <Match when={phase() === 'exited'}>
            <div class="agent-dock-ended">
              <span>{t('agent_exited')}</span>
              <button type="button" class="agent-dock-button" onClick={() => void connect()}>{t('agent_start_again')}</button>
            </div>
          </Match>
        </Switch>
      </div>
    </aside>
  );
};
