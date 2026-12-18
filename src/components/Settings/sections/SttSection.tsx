import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import { t, useLanguageStore, LANGUAGES, languageName } from '../../../i18n';
import { useSttStore, type SttProvider } from '../../../store/sttStore';

/** Speech recognition languages: the UI languages, with the code Whisper and Deepgram use for Norwegian. */
const STT_LANGUAGES = LANGUAGES.map((l) => (l.code === 'nb' ? 'no' : l.code));

const formatSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
};

const ESTIMATED_SIZE: Record<string, string> = { tiny: '~75 MB', base: '~142 MB' };

export const SttSection = () => {
  const stt = useSttStore();
  const lang = useLanguageStore();
  const actions = () => useSttStore.getState();
  const [downloading, setDownloading] = createSignal<string | null>(null);

  onSettled(() => {
    void actions().loadSettings();
    void actions().loadWhisperModels();
  });

  const languages = createMemo(() => {
    const ui = lang.language;
    return STT_LANGUAGES.map((code) => ({ code, label: languageName(code, ui) }))
      .sort((a, b) => a.label.localeCompare(b.label, ui));
  });

  const download = async (name: string) => {
    setDownloading(name);
    try {
      await actions().downloadModel(name);
    } catch {
      // error logged in store
    } finally {
      setDownloading(null);
    }
  };

  const provider = (value: SttProvider, name: string, desc: string, warning?: string) => (
    <label class={`stt-provider-option ${stt.settings.provider === value ? 'active' : ''}`}>
      <input type="radio" name="stt-provider" value={value} checked={stt.settings.provider === value} onChange={() => void actions().saveSettings({ provider: value })} />
      <div class="stt-provider-info">
        <div class="stt-provider-name">{name}</div>
        <div class="stt-provider-desc">{desc}</div>
        {warning !== undefined && <div class="stt-provider-warning">{warning}</div>}
      </div>
    </label>
  );

  return (
    <div class="settings-content">
      <h2>{t('voice_stt')}</h2>
      <div class="settings-group">
        <h3>{t('provider')}</h3>
        <div class="stt-provider-options">
          {provider('deepgram', t('deepgram_cloud'), t('deepgram_desc'))}
          {provider('local_whisper', t('whisper_local'), t('whisper_desc'), t('whisper_warning'))}
        </div>
      </div>

      <Show when={stt.settings.provider === 'deepgram'}>
        <div class="settings-group">
          <h3>{t('deepgram_api_key')}</h3>
          <input
            type="password"
            class="stt-language-select"
            value={stt.settings.deepgram_api_key ?? ''}
            onChange={(e) => void actions().saveSettings({ deepgram_api_key: e.currentTarget.value || null })}
            placeholder={t('deepgram_api_key_placeholder')}
            autocomplete="off"
            spellcheck="false"
          />
          <p class="stt-provider-desc">{t('deepgram_api_key_help')}</p>
        </div>
      </Show>

      <div class="settings-group">
        <h3>{t('recognition_language')}</h3>
        <select class="stt-language-select" value={stt.settings.language} onChange={(e) => void actions().saveSettings({ language: e.currentTarget.value })} autocomplete="off">
          <For each={languages()}>{(l) => <option value={l.code}>{l.label}</option>}</For>
          <option value="multi">{t('lang_auto')}</option>
        </select>
      </div>

      <Show when={stt.settings.provider === 'local_whisper'}>
        <div class="settings-group">
          <h3>{t('whisper_models')}</h3>
          <div class="stt-models-list">
            <For each={stt.whisperModels}>
              {(model) => (
                <div class="stt-model-item">
                  <div class="stt-model-info">
                    <div class="stt-model-name">
                      {model.name}
                      <Show when={stt.settings.whisper_model === model.name}>
                        <span class="stt-model-active"> {t('model_active')}</span>
                      </Show>
                    </div>
                    <div class="stt-model-size">
                      {model.downloaded && model.size ? formatSize(model.size) : (ESTIMATED_SIZE[model.name] ?? '~466 MB')}
                    </div>
                  </div>
                  <div class="stt-model-actions">
                    <Show
                      when={model.downloaded}
                      fallback={
                        <button class="stt-model-download-btn" disabled={stt.loading || downloading() !== null} onClick={() => void download(model.name)}>
                          {downloading() === model.name ? t('downloading_model') : t('download')}
                        </button>
                      }
                    >
                      <span class="stt-model-downloaded">{t('downloaded')}</span>
                      <Show when={stt.settings.whisper_model !== model.name}>
                        <button class="stt-model-select-btn" onClick={() => void actions().saveSettings({ whisper_model: model.name })}>{t('select')}</button>
                      </Show>
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
};
