import { createEffect, createSignal, Match, Show, Switch } from 'solid-js';
import { getTransport } from '../../transport';
import { DEFAULT_CHAT_TRANSLATION, translationSessionKey, translationChatKey, originalKey, useTranslationStore } from '../../store/translationStore';
import { TranslationScheduler, type TranslationResult } from '../../services/translationRuntime';
import { manualKey, useManualTranslationStore } from '../../store/manualTranslation';
import { MarkdownRenderer } from './MarkdownRenderer';
import { t } from '../../i18n';

const scheduler = new TranslationScheduler();
const STATUS_STYLE = { 'font-size': '0.8em', 'opacity': 0.85, 'margin-top': '6px' } as const;

export function TranslatedText(props: {
  accountId: string; chatId: number; messageId: number; text: string; outgoing: boolean; markdown: boolean;
}) {
  const translations = useTranslationStore();
  const scope = () => translationChatKey(props.accountId, props.chatId);
  const preferences = () => translations.chats[scope()] ?? DEFAULT_CHAT_TRANSLATION;
  // A translation I asked for from the message menu replaces the chat's automatic one for this message.
  const manual = useManualTranslationStore();
  const manualItem = () => manual.items[manualKey(props.accountId, props.chatId, props.messageId)];
  // The target whose translation I flipped back to the original; another target starts translated again.
  const [manualOriginal, setManualOriginal] = createSignal<string | null>(null);
  const target = () => (!manualItem() && !props.outgoing && preferences().incomingEnabled ? preferences().incomingTarget.trim() : '');
  const visibilityKey = () => JSON.stringify([scope(), props.messageId, target()]);
  const [node, setNode] = createSignal<HTMLDivElement>();
  const [seen, setSeen] = createSignal<string | null>(null);
  const visible = () => seen() === visibilityKey();
  const [result, setResult] = createSignal<{ key: string; value: TranslationResult } | null>(null);
  const [original, setOriginal] = createSignal(false);
  const [showMine, setShowMine] = createSignal(false);
  // What I typed before it was translated and sent (kept on this device only).
  const mine = () => (props.outgoing ? translations.originals[originalKey(props.accountId, props.chatId, props.messageId)] : undefined);
  const [attempt, setAttempt] = createSignal(0);
  const key = () => JSON.stringify([translationSessionKey(), scope(), props.messageId, props.text, target(), translations.generation]);

  createEffect(
    () => ({ el: node(), target: target(), visibilityKey: visibilityKey() }),
    ({ el, target, visibilityKey }) => {
      if (!el || !target) return;
      // Virtualized overscan is mounted but is not permission to translate hidden history.
      const observer = new IntersectionObserver(
        (entries) => setSeen(entries.some((entry) => entry.isIntersecting) ? visibilityKey : null),
        { root: el.closest('.messages-container') },
      );
      observer.observe(el);
      return () => observer.disconnect();
    },
  );

  createEffect(
    () => ({ key: key(), target: target(), visible: visible(), text: props.text, attempt: attempt(), generation: translations.generation }),
    ({ key, target, visible, text, generation }) => {
      setOriginal(false);
      if (!target || !visible || !text.trim()) return;
      const backend = translationSessionKey();
      const transport = getTransport();
      return scheduler.subscribe(key, async () => {
        if (translationSessionKey() !== backend || useTranslationStore.getState().generation !== generation) throw new Error('Translation settings or connection changed. Retry translation.');
        const response = await transport.call<{ text: string }>('translate_text', { text, targetLanguage: target });
        return response.text;
      }, (value) => setResult({ key, value }));
    },
  );

  const current = () => {
    const r = result();
    return r?.key === key() ? r.value : null;
  };
  const hasMine = () => !!mine() && mine() !== props.text;
  const manualText = () => {
    const item = manualItem();
    return item?.status === 'done' && manualOriginal() !== item.target ? item.text : undefined;
  };
  const display = () => (hasMine() && showMine() ? mine()! : manualText() || (target() && !original() && current()?.text) || props.text);

  return (
    <div ref={(el) => setNode(el)}>
      <Show when={props.markdown} fallback={display()}>
        <MarkdownRenderer text={display()} />
      </Show>
      <Show when={hasMine()}>
        <div class="translation-message-status" style={STATUS_STYLE}>
          <button type="button" onClick={(event) => { event.stopPropagation(); setShowMine((value) => !value); }}>
            {t(showMine() ? 'translation_sent_text' : 'translation_my_original')}
          </button>
        </div>
      </Show>
      <Show when={manualItem()}>
        {(item) => (
          <div class="translation-message-status" style={STATUS_STYLE}>
            <Switch>
              <Match when={item().status === 'loading'}>{t('translation_translating')}</Match>
              <Match when={item().status === 'done'}>
                <button type="button" onClick={(event) => { event.stopPropagation(); setManualOriginal((value) => (value === item().target ? null : item().target)); }}>
                  {t(manualOriginal() === item().target ? 'translation_result' : 'translation_original')}
                </button>
              </Match>
              <Match when={item().status === 'error'}>
                <span title={item().error}>{t('translation_failed')}: {item().error}</span>{' '}
                <button type="button" onClick={(event) => { event.stopPropagation(); void manual.translate(props.accountId, props.chatId, props.messageId, props.text, item().target); }}>
                  {t('translation_retry')}
                </button>
              </Match>
            </Switch>
          </div>
        )}
      </Show>
      <Show when={target()}>
        <div class="translation-message-status" style={STATUS_STYLE}>
          <Switch fallback={visible() ? t('translation_translating') : null}>
            <Match when={current()?.text}>
              <button type="button" onClick={(event) => { event.stopPropagation(); setOriginal((value) => !value); }}>
                {t(original() ? 'translation_result' : 'translation_original')}
              </button>
            </Match>
            <Match when={current()?.error}>
              {(error) => (
                <>
                  <span title={error()}>{t('translation_failed')}: {error()}</span>{' '}
                  <button type="button" onClick={(event) => { event.stopPropagation(); scheduler.forget(key()); setResult(null); setAttempt((value) => value + 1); }}>
                    {t('translation_retry')}
                  </button>
                </>
              )}
            </Match>
          </Switch>
        </div>
      </Show>
    </div>
  );
}
