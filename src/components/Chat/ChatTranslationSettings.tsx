import { createEffect, createSignal, createUniqueId, For, onSettled, Show } from 'solid-js';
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
  // Draft follows the saved target until the user types; a new target resets it.
  const [draft, setDraft] = createSignal(() => props.target);
  const [invalid, setInvalid] = createSignal(false);
  createEffect(() => props.target, () => { setInvalid(false); });
  const commitTarget = () => {
    const value = draft().trim();
    if (!value) { setInvalid(true); return; }
    setDraft(value);
    setInvalid(false);
    if (value !== props.target) props.onTarget(value);
  };
  return (
    <div>
      <div class="chat-translation-toggle">
        <span id={`${id}-label`}>{t(props.direction === 'incoming' ? 'translation_incoming' : 'translation_outgoing')}</span>
        <label class="toggle-switch">
          <input type="checkbox" checked={props.enabled} aria-labelledby={`${id}-label`}
            disabled={!props.enabled && (!props.providerReady || !draft().trim())}
            onChange={(event) => {
              const value = draft().trim();
              const checked = event.currentTarget.checked;
              if (checked && !value) { event.currentTarget.checked = props.enabled; setInvalid(true); return; }
              props.onEnabled(checked, value || props.target);
            }} />
          <span class="toggle-slider" />
        </label>
      </div>
      <p class="translation-description">{t(props.direction === 'incoming' ? 'translation_incoming_help' : 'translation_outgoing_help')}</p>
      <label class="translation-field" for={`${id}-target`}>
        <span>{t('translation_target_language')}</span>
        <input id={`${id}-target`} list={`${id}-languages`} value={draft()}
          placeholder={t('translation_target_placeholder')} aria-label={t('translation_target_language')} autocomplete="off" maxlength={80}
          aria-invalid={invalid() ? 'true' : 'false'} aria-describedby={invalid() ? `${id}-error` : undefined}
          onInput={(event) => { setDraft(event.currentTarget.value); setInvalid(false); }}
          onBlur={commitTarget}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} />
        <datalist id={`${id}-languages`}>
          <For each={LANGUAGES}>{(item) => <option value={item.code}>{languageName(item.code, currentLanguage())}</option>}</For>
        </datalist>
        <Show when={invalid()}>
          <span id={`${id}-error`} class="chat-translation-target-error" role="alert">{t('translation_target_required')}</span>
        </Show>
      </label>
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
        <p class="translation-description">{t('translation_chat_disclosure')}</p>
        <Show when={!providerReady()}>
          <p class="translation-description" role="status">{translation.loading ? t('loading') : t('translation_provider_needed')}</p>
        </Show>
        <DirectionSettings direction="incoming" enabled={preferences().incomingEnabled}
          target={preferences().incomingTarget} providerReady={providerReady()}
          onEnabled={(incomingEnabled, incomingTarget) => setPreferences(props.accountId, props.chatId, { incomingEnabled, incomingTarget })}
          onTarget={(incomingTarget) => setPreferences(props.accountId, props.chatId, { incomingTarget })} />
        <DirectionSettings direction="outgoing" enabled={preferences().outgoingEnabled}
          target={preferences().outgoingTarget} providerReady={providerReady()}
          onEnabled={(outgoingEnabled, outgoingTarget) => setPreferences(props.accountId, props.chatId, { outgoingEnabled, outgoingTarget })}
          onTarget={(outgoingTarget) => setPreferences(props.accountId, props.chatId, { outgoingTarget })} />
        <button type="button" class="translation-button" onClick={() => setShowProvider(true)}>{t('translation_configure_provider')}</button>
      </section>
      <Show when={showProvider()}>
        <AccountSettings initialSection="translation" onClose={() => setShowProvider(false)} />
      </Show>
    </>
  );
};
