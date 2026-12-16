import { createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js';
import { invoke } from '../../transport';
import { Chat } from '../../types/telegram';
import { t } from '../../i18n';
import { parseFloodWait } from '../../utils/floodWait';

type Phase = 'confirm' | 'running' | 'done';
interface Failure { chat: Chat; reason: string }

interface Props {
  accountId: string;
  chats: Chat[];
  /** Called after each batch of successful leaves so the list updates live. */
  onLeft: (ids: number[]) => void;
  onClose: () => void;
}

const PAUSE_MS = 1000; // gentle pacing: Telegram throttles bursts of leaves
const MAX_FLOOD_RETRIES = 2;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const BulkLeaveDialog = (props: Props) => {
  const [phase, setPhase] = createSignal<Phase>('confirm');
  const [done, setDone] = createSignal(0);
  const [current, setCurrent] = createSignal('');
  const [waitLeft, setWaitLeft] = createSignal(0);
  const [failures, setFailures] = createSignal<Failure[]>([]);
  const [leftCount, setLeftCount] = createSignal(0);
  let stop = false;
  let mounted = true;
  onCleanup(() => { mounted = false; stop = true; });

  const run = async (list: Chat[]) => {
    stop = false;
    setPhase('running');
    setDone(0);
    setFailures([]);
    const failed: Failure[] = [];
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      if (stop) break;
      const chat = list[i];
      setCurrent(chat.title);
      let attempt = 0;
      for (;;) {
        try {
          await invoke('delete_and_leave_chat', { accountId: props.accountId, chatId: chat.id });
          ok++;
          props.onLeft([chat.id]);
          break;
        } catch (err) {
          const wait = parseFloodWait(err);
          if (wait != null && attempt < MAX_FLOOD_RETRIES && !stop) {
            attempt++;
            for (let s = wait + 1; s > 0 && !stop; s--) {
              if (mounted) setWaitLeft(s);
              await sleep(1000);
            }
            if (mounted) setWaitLeft(0);
            continue;
          }
          failed.push({ chat, reason: wait != null ? t('bulk_flood') : String(err).replace(/^Error:\s*/, '') });
          break;
        }
      }
      if (mounted) setDone(i + 1);
      if (i < list.length - 1 && !stop) await sleep(PAUSE_MS);
    }
    if (!mounted) return;
    setLeftCount((n) => n + ok);
    setFailures(failed);
    setPhase('done');
  };

  const preview = () => props.chats.slice(0, 5).map((c) => c.title).join(', ');
  const total = () => props.chats.length;

  return (
    <div class="confirm-dialog-overlay" onClick={() => { if (phase() !== 'running') props.onClose(); }}>
      <div class="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <Switch>
          <Match when={phase() === 'confirm'}>
            <h3>{t('bulk_confirm_title', { n: String(total()) })}</h3>
            <p>
              {preview()}{total() > 5 ? ` +${total() - 5}` : ''}
              <br />
              {t('bulk_confirm_note')}
            </p>
            <div class="confirm-dialog-actions">
              <button class="confirm-dialog-btn cancel" onClick={() => props.onClose()}>{t('cancel')}</button>
              <button class="confirm-dialog-btn danger" onClick={() => run(props.chats)}>
                {t('bulk_leave', { n: String(total()) })}
              </button>
            </div>
          </Match>
          <Match when={phase() === 'running'}>
            <h3>{t('bulk_running', { done: String(done()), n: String(total()) })}</h3>
            <div class="bulk-progress"><div style={{ 'width': `${(done() / total()) * 100}%` }} /></div>
            <p>
              {waitLeft() > 0 ? t('bulk_waiting', { s: String(waitLeft()) }) : current()}
            </p>
            <div class="confirm-dialog-actions">
              <button class="confirm-dialog-btn cancel" onClick={() => { stop = true; }}>
                {t('bulk_stop')}
              </button>
            </div>
          </Match>
          <Match when={phase() === 'done'}>
            <h3>{t('bulk_done', { ok: String(leftCount()), n: String(total()) })}</h3>
            <Show when={failures().length > 0}>
              <ul class="bulk-failures">
                <For each={failures()}>{(f) => <li><b>{f.chat.title}</b>: {f.reason}</li>}</For>
              </ul>
            </Show>
            <div class="confirm-dialog-actions">
              <Show when={failures().length > 0}>
                <button class="confirm-dialog-btn danger" onClick={() => run(failures().map((f) => f.chat))}>
                  {t('bulk_retry', { n: String(failures().length) })}
                </button>
              </Show>
              <button class="confirm-dialog-btn cancel" onClick={() => props.onClose()}>{t('bulk_close')}</button>
            </div>
          </Match>
        </Switch>
      </div>
    </div>
  );
};
