import { createEffect, createSignal, For, onSettled, Show } from 'solid-js';
import { t } from '../../i18n';
import { useTranslationStore, type ProviderKind } from '../../store/translationStore';
import './TranslationSettings.css';

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

export const TranslationSettings = () => {
  const store = useTranslationStore();
  const actions = () => useTranslationStore.getState();
  const profiles = () => store.settings?.profiles ?? [];
  // 'new' edits an unsaved provider; otherwise the id of the saved one being edited.
  const [selected, setSelected] = createSignal<string>('new');
  const [name, setName] = createSignal('');
  const [kind, setKind] = createSignal<ProviderKind>('openai');
  const [baseUrl, setBaseUrl] = createSignal(useTranslationStore.getState().settings?.base_url ?? '');
  const [model, setModel] = createSignal(useTranslationStore.getState().settings?.model ?? '');
  const [apiKey, setApiKey] = createSignal('');
  const [clearKey, setClearKey] = createSignal(false);
  const [dirty, setDirty] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [saved, setSaved] = createSignal(false);
  // Follow the active provider until the user picks something else.
  const [picked, setPicked] = createSignal(false);

  onSettled(() => { void actions().loadSettings(); void actions().loadPresets(); });

  createEffect(
    () => ({
      settings: store.settings,
      active: store.settings?.active,
      list: profiles().map((p) => ({ id: p.id, name: p.name, kind: p.kind, base_url: p.base_url, model: p.model })),
      dirty: dirty(),
      picked: picked(),
      selected: selected(),
    }),
    ({ settings, active, list, dirty, picked, selected }) => {
      if (!settings || dirty) return;
      const profile = picked ? list.find((p) => p.id === selected) : list.find((p) => p.id === active) ?? list[0];
      if (profile) {
        setSelected(profile.id); setName(profile.name); setKind(profile.kind);
        setBaseUrl(profile.base_url); setModel(profile.model);
      } else if (!picked && selected !== 'new') {
        setSelected('new');
      } else if (selected === 'new' && list.length === 0) {
        setBaseUrl(settings.base_url); setModel(settings.model);
      }
    },
  );

  const choose = (id: string) => {
    setPicked(true); setSelected(id); setDirty(false); setSaved(false); setError(null); setApiKey(''); setClearKey(false);
    const profile = profiles().find((p) => p.id === id);
    if (profile) { setName(profile.name); setKind(profile.kind); setBaseUrl(profile.base_url); setModel(profile.model); }
    else { setName(''); setKind('openai'); setBaseUrl(''); setModel(''); }
  };
  const applyPreset = (id: string) => {
    const preset = store.presets.find((p) => p.id === id);
    if (!preset) return;
    setSelected('new'); setPicked(true); setName(preset.name); setKind(preset.kind); setBaseUrl(preset.base_url); setModel(preset.model_hint);
    setApiKey(''); setClearKey(false); setSaved(false); setError(null); setDirty(true);
  };
  const currentProfile = () => profiles().find((p) => p.id === selected());
  const keySet = () => currentProfile()?.api_key_set ?? false;

  const edited = () => { setDirty(true); setSaved(false); setError(null); };
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    try {
      const url = new URL(baseUrl().trim());
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch {
      setError(t('translation_url_invalid'));
      return;
    }
    if (!model().trim()) { setError(t('translation_model_required')); return; }
    setSaving(true);
    try {
      const isNew = selected() === 'new';
      const id = await actions().saveProfile(isNew ? null : selected(), {
        name: name().trim() || (kind() === 'anthropic' ? 'Anthropic' : 'Provider'),
        kind: kind(),
        base_url: baseUrl().trim(),
        model: model().trim(),
        ...(clearKey() ? { api_key: '' } : apiKey().trim() ? { api_key: apiKey().trim() } : {}),
      }, isNew);
      if (id) { setSelected(id); setPicked(true); }
      setApiKey('');
      setClearKey(false);
      setDirty(false);
      setSaved(true);
    } catch (cause) {
      setError(errorText(cause));
    } finally { setSaving(false); }
  };

  return (
    <div class="settings-content translation-settings">
      <h2>{t('translation_title')}</h2>
      <p class="translation-description">{t('translation_provider_description')}</p>
      <p class="translation-description">{t('translation_disclosure')}</p>
      <Show when={!store.settings && store.loading}><p role="status">{t('loading')}</p></Show>
      <Show when={!store.settings && store.error}>
        <div class="translation-error" role="alert">
          <p>{t('translation_load_error')}</p>
          <p>{store.error}</p>
          <button type="button" class="translation-button" onClick={() => void actions().loadSettings()} disabled={store.loading}>{t('translation_retry_load')}</button>
        </div>
      </Show>
      <form onSubmit={submit}>
        <fieldset class="translation-fields" disabled={saving() || store.loading || !store.settings}>
          <label class="translation-field" for="translation-profile">
            <span>{t('translation_profile')}</span>
            <select id="translation-profile" aria-label={t('translation_profile')} value={selected()} onChange={(event) => choose(event.currentTarget.value)}>
              <For each={profiles()}>
                {(p) => <option value={p.id}>{p.name}{p.id === store.settings?.active ? ` (${t('translation_active')})` : ''}</option>}
              </For>
              <option value="new">{t('translation_profile_new')}</option>
            </select>
          </label>
          <Show when={store.presets.length > 0}>
            <div class="translation-presets" role="group" aria-label={t('translation_presets')}>
              <small>{t('translation_presets')}</small>
              <For each={store.presets}>
                {(p) => <button type="button" class="translation-button translation-button-subtle" onClick={() => applyPreset(p.id)}>{p.name}</button>}
              </For>
            </div>
          </Show>
          <label class="translation-field" for="translation-name">
            <span>{t('translation_profile_name')}</span>
            <input id="translation-name" aria-label={t('translation_profile_name')} value={name()} maxlength={60} autocomplete="off"
              onInput={(event) => { setName(event.currentTarget.value); edited(); }} />
          </label>
          <label class="translation-field" for="translation-kind">
            <span>{t('translation_kind')}</span>
            <select id="translation-kind" aria-label={t('translation_kind')} value={kind()} onChange={(event) => { setKind(event.currentTarget.value as ProviderKind); edited(); }}>
              <option value="openai">{t('translation_kind_openai')}</option>
              <option value="anthropic">{t('translation_kind_anthropic')}</option>
            </select>
          </label>
          <label class="translation-field" for="translation-base-url">
            <span>{t('translation_base_url')}</span>
            <input id="translation-base-url" aria-label={t('translation_base_url')} type="url" value={baseUrl()} placeholder={kind() === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'}
              autocomplete="off" autocapitalize="off" spellcheck={false} required
              onInput={(event) => { setBaseUrl(event.currentTarget.value); edited(); }} />
            <small>{t('translation_base_url_help')}</small>
          </label>
          <label class="translation-field" for="translation-model">
            <span>{t('translation_model')}</span>
            <input id="translation-model" aria-label={t('translation_model')} value={model()} placeholder={t('translation_model_placeholder')}
              autocomplete="off" autocapitalize="off" spellcheck={false} required
              onInput={(event) => { setModel(event.currentTarget.value); edited(); }} />
          </label>
          <label class="translation-field" for="translation-api-key">
            <span>{t('translation_api_key')}</span>
            <input id="translation-api-key" aria-label={t('translation_api_key')} type="password" value={apiKey()}
              placeholder={keySet() && !clearKey() ? t('translation_key_keep') : t('translation_key_placeholder')}
              autocomplete="new-password" autocapitalize="off" spellcheck={false}
              onInput={(event) => { setApiKey(event.currentTarget.value); setClearKey(false); edited(); }} />
            <small role="status">{clearKey() ? t('translation_key_clear_pending') : keySet() ? t('translation_key_configured') : t('translation_key_not_set')}</small>
            <small>{t('translation_key_help')}</small>
          </label>
          <Show when={keySet()}>
            <button type="button" class="translation-button translation-button-subtle"
              onClick={() => { setClearKey(!clearKey()); setApiKey(''); edited(); }}>
              {clearKey() ? t('translation_key_undo_clear') : t('translation_key_clear')}
            </button>
          </Show>
          <div class="translation-actions">
            <button type="submit" class="translation-button translation-button-primary" disabled={!dirty()}>
              {saving() ? t('translation_saving') : t('save')}
            </button>
            <Show when={currentProfile()}>
              {(profile) => (
                <>
                  <Show when={profile().id !== store.settings?.active}>
                    <button type="button" class="translation-button" onClick={() => void actions().activateProfile(profile().id).catch((cause) => setError(errorText(cause)))}>{t('translation_use_profile')}</button>
                  </Show>
                  <button type="button" class="translation-button translation-button-subtle" onClick={() => void actions().deleteProfile(profile().id).then(() => { setPicked(false); setDirty(false); }).catch((cause) => setError(errorText(cause)))}>{t('translation_delete_profile')}</button>
                </>
              )}
            </Show>
            <Show when={saved()}><span class="translation-saved" role="status">{t('translation_saved')}</span></Show>
          </div>
        </fieldset>
      </form>
      <Show when={error()}><div class="translation-error" role="alert"><p>{error()}</p><p>{t('translation_save_error_help')}</p></div></Show>
      <p class="translation-description">{t('translation_chat_setup_help')}</p>
    </div>
  );
};
