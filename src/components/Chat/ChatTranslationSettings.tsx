import { createSignal, createUniqueId, For, onSettled, Show } from 'solid-js';
import { t, currentLanguage, LANGUAGES, languageName } from '../../i18n';
import { DEFAULT_CHAT_TRANSLATION, translationChatKey, useTranslationStore } from '../../store/translationStore';
import { AccountSettings } from '../Settings/AccountSettings';
import '../Settings/TranslationSettings.css';

interface DirectionProps {
  direction: 'incoming' | 'outgoing';
  enabled: boolean;
  target: string;
  providerReady: boolean;
  onEnabled: (enabled: boolean, target: string) => void;
  onTarget: (target: string) => void;
}

const DirectionSettings = (props: DirectionProps) => {
  const id = createUniqueId();
  const known = () => LANGUAGES.some((item) => item.code === props.target);
  return (
    <div class="chat-translation-direction">
      <div class="chat-translation-toggle">
        <div class="chat-translation-toggle-text">
          <span id={`${id}-label`}>{t(props.direction === 'incoming' ? 'translation_incoming' : 'translation_outgoing')}</span>
          <small>{t(props.direction === 'incoming' ? 'translation_incoming_help' : 'translation_outgoing_help')}</small>
        </div>
        <label class="toggle-switch">
          <input type="checkbox" checked={props.enabled} aria-labelledby={`${id}-label`}
            disabled={!props.enabled && (!props.providerReady || !props.target)}
            onChange={(event) => props.onEnabled(event.currentTarget.checked, props.target)} />
          <span class="toggle-slider" />
        </label>
      </div>
      <Show when={props.enabled}>
        <label class="translation-field" for={`${id}-target`}>
          <span>{t('translation_target_language')}</span>
          <select id={`${id}-target`} onChange={(event) => props.onTarget(event.currentTarget.value)}>
            {/* a target typed by hand before the list existed stays selectable */}
            <Show when={props.target && !known()}>
              <option value={props.target} selected>{props.target}</option>
            </Show>
            <For each={LANGUAGES}>
              {(item) => <option value={item.code} selected={item.code === props.target}>{languageName(item.code, currentLanguage())}</option>}
            </For>
          </select>
        </label>
      </Show>
    </div>
  );
};

export const ChatTranslationSettings = (props: { accountId: string; chatId: number }) => {
  const translation = useTranslationStore();
  const preferences = () => translation.chats[translationChatKey(props.accountId, props.chatId)] ?? DEFAULT_CHAT_TRANSLATION;
  const providerReady = () => Boolean(translation.settings?.base_url && translation.settings.model);
  const setPreferences: typeof translation.setChatPreferences = (...args) => useTranslationStore.getState().setChatPreferences(...args);
  const [showProvider, setShowProvider] = createSignal(false);
  onSettled(() => { void useTranslationStore.getState().loadSettings(); });
  return (
    <>
      <section class="chat-info-section chat-translation-controls" aria-label={t('translation_title')}>
        <div class="chat-info-section-title">{t('translation_title')}</div>
        <Show when={!providerReady()}>
          <p class="chat-info-note" role="status">{translation.loading ? t('loading') : t('translation_provider_needed')}</p>
        </Show>
        <DirectionSettings direction="incoming" enabled={preferences().incomingEnabled}
          target={preferences().incomingTarget} providerReady={providerReady()}
          onEnabled={(incomingEnabled, incomingTarget) => setPreferences(props.accountId, props.chatId, { incomingEnabled, incomingTarget })}
          onTarget={(incomingTarget) => setPreferences(props.accountId, props.chatId, { incomingTarget })} />
        <DirectionSettings direction="outgoing" enabled={preferences().outgoingEnabled}
          target={preferences().outgoingTarget} providerReady={providerReady()}
          onEnabled={(outgoingEnabled, outgoingTarget) => setPreferences(props.accountId, props.chatId, { outgoingEnabled, outgoingTarget })}
          onTarget={(outgoingTarget) => setPreferences(props.accountId, props.chatId, { outgoingTarget })} />
        <button type="button" class="chat-info-link-row" onClick={() => setShowProvider(true)}>{t('translation_configure_provider')}</button>
        <p class="chat-info-note">{t('translation_chat_disclosure')}</p>
      </section>
      <Show when={showProvider()}>
        <AccountSettings initialSection="translation" onClose={() => setShowProvider(false)} />
      </Show>
    </>
  );
};
