import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from '../../i18n';
import { useTranslationStore, type ProviderKind } from '../../store/translationStore';
import './TranslationSettings.css';

export const TranslationSettings = () => {
  const { t } = useTranslation();
  const settings = useTranslationStore((state) => state.settings);
  const loading = useTranslationStore((state) => state.loading);
  const loadError = useTranslationStore((state) => state.error);
  const loadSettings = useTranslationStore((state) => state.loadSettings);
  const presets = useTranslationStore((state) => state.presets);
  const loadPresets = useTranslationStore((state) => state.loadPresets);
  const saveProfile = useTranslationStore((state) => state.saveProfile);
  const deleteProfile = useTranslationStore((state) => state.deleteProfile);
  const activateProfile = useTranslationStore((state) => state.activateProfile);
  const profiles = settings?.profiles ?? [];
  // 'new' edits an unsaved provider; otherwise the id of the saved one being edited.
  const [selected, setSelected] = useState<string>('new');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ProviderKind>('openai');
  const [baseUrl, setBaseUrl] = useState(settings?.base_url ?? '');
  const [model, setModel] = useState(settings?.model ?? '');
  const [apiKey, setApiKey] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => { void loadSettings(); void loadPresets(); }, [loadSettings, loadPresets]);
  // Follow the active provider until the user picks something else.
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (!settings || dirty) return;
    const profile = picked ? profiles.find((p) => p.id === selected) : profiles.find((p) => p.id === settings.active) ?? profiles[0];
    if (profile) {
      setSelected(profile.id); setName(profile.name); setKind(profile.kind);
      setBaseUrl(profile.base_url); setModel(profile.model);
    } else if (!picked && selected !== 'new') {
      setSelected('new');
    } else if (!profile && selected === 'new' && profiles.length === 0) {
      setBaseUrl(settings.base_url); setModel(settings.model);
    }
  }, [settings, dirty, picked, selected]);

  const choose = (id: string) => {
    setPicked(true); setSelected(id); setDirty(false); setSaved(false); setError(null); setApiKey(''); setClearKey(false);
    const profile = profiles.find((p) => p.id === id);
    if (profile) { setName(profile.name); setKind(profile.kind); setBaseUrl(profile.base_url); setModel(profile.model); }
    else { setName(''); setKind('openai'); setBaseUrl(''); setModel(''); }
  };
  const applyPreset = (id: string) => {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    setSelected('new'); setPicked(true); setName(preset.name); setKind(preset.kind); setBaseUrl(preset.base_url); setModel(preset.model_hint);
    setApiKey(''); setClearKey(false); setSaved(false); setError(null); setDirty(true);
  };
  const currentProfile = profiles.find((p) => p.id === selected);
  const keySet = currentProfile ? currentProfile.api_key_set : false;

  const edited = () => { setDirty(true); setSaved(false); setError(null); };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    try {
      const url = new URL(baseUrl.trim());
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch {
      setError(t('translation_url_invalid'));
      return;
    }
    if (!model.trim()) { setError(t('translation_model_required')); return; }
    setSaving(true);
    try {
      const id = await saveProfile(selected === 'new' ? null : selected, {
        name: name.trim() || (kind === 'anthropic' ? 'Anthropic' : 'Provider'),
        kind,
        base_url: baseUrl.trim(),
        model: model.trim(),
        ...(clearKey ? { api_key: '' } : apiKey.trim() ? { api_key: apiKey.trim() } : {}),
      }, selected === 'new');
      if (id) { setSelected(id); setPicked(true); }
      setApiKey('');
      setClearKey(false);
      setDirty(false);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally { setSaving(false); }
  };

  return (
    <div className="settings-content translation-settings">
      <h2>{t('translation_title')}</h2>
      <p className="translation-description">{t('translation_provider_description')}</p>
      <p className="translation-description">{t('translation_disclosure')}</p>
      {!settings && loading && <p role="status">{t('loading')}</p>}
      {!settings && loadError && (
        <div className="translation-error" role="alert">
          <p>{t('translation_load_error')}</p>
          <p>{loadError}</p>
          <button type="button" className="translation-button" onClick={() => void loadSettings()} disabled={loading}>{t('translation_retry_load')}</button>
        </div>
      )}
      <form onSubmit={submit}>
        <fieldset className="translation-fields" disabled={saving || loading || !settings}>
          <label className="translation-field" htmlFor="translation-profile">
            <span>{t('translation_profile')}</span>
            <select id="translation-profile" aria-label={t('translation_profile')} value={selected} onChange={(event) => choose(event.target.value)}>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === settings?.active ? ` (${t('translation_active')})` : ''}</option>)}
              <option value="new">{t('translation_profile_new')}</option>
            </select>
          </label>
          {presets.length > 0 && (
            <div className="translation-presets" role="group" aria-label={t('translation_presets')}>
              <small>{t('translation_presets')}</small>
              {presets.map((p) => <button key={p.id} type="button" className="translation-button translation-button-subtle" onClick={() => applyPreset(p.id)}>{p.name}</button>)}
            </div>
          )}
          <label className="translation-field" htmlFor="translation-name">
            <span>{t('translation_profile_name')}</span>
            <input id="translation-name" aria-label={t('translation_profile_name')} value={name} maxLength={60} autoComplete="off"
              onChange={(event) => { setName(event.target.value); edited(); }} />
          </label>
          <label className="translation-field" htmlFor="translation-kind">
            <span>{t('translation_kind')}</span>
            <select id="translation-kind" aria-label={t('translation_kind')} value={kind} onChange={(event) => { setKind(event.target.value as ProviderKind); edited(); }}>
              <option value="openai">{t('translation_kind_openai')}</option>
              <option value="anthropic">{t('translation_kind_anthropic')}</option>
            </select>
          </label>
          <label className="translation-field" htmlFor="translation-base-url">
            <span>{t('translation_base_url')}</span>
            <input id="translation-base-url" aria-label={t('translation_base_url')} type="url" value={baseUrl} placeholder={kind === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'}
              autoComplete="off" autoCapitalize="off" spellCheck={false} required
              onChange={(event) => { setBaseUrl(event.target.value); edited(); }} />
            <small>{t('translation_base_url_help')}</small>
          </label>
          <label className="translation-field" htmlFor="translation-model">
            <span>{t('translation_model')}</span>
            <input id="translation-model" aria-label={t('translation_model')} value={model} placeholder={t('translation_model_placeholder')}
              autoComplete="off" autoCapitalize="off" spellCheck={false} required
              onChange={(event) => { setModel(event.target.value); edited(); }} />
          </label>
          <label className="translation-field" htmlFor="translation-api-key">
            <span>{t('translation_api_key')}</span>
            <input id="translation-api-key" aria-label={t('translation_api_key')} type="password" value={apiKey}
              placeholder={keySet && !clearKey ? t('translation_key_keep') : t('translation_key_placeholder')}
              autoComplete="new-password" autoCapitalize="off" spellCheck={false}
              onChange={(event) => { setApiKey(event.target.value); setClearKey(false); edited(); }} />
            <small role="status">{clearKey ? t('translation_key_clear_pending') : keySet ? t('translation_key_configured') : t('translation_key_not_set')}</small>
            <small>{t('translation_key_help')}</small>
          </label>
          {keySet && (
            <button type="button" className="translation-button translation-button-subtle"
              onClick={() => { setClearKey(!clearKey); setApiKey(''); edited(); }}>
              {clearKey ? t('translation_key_undo_clear') : t('translation_key_clear')}
            </button>
          )}
          <div className="translation-actions">
            <button type="submit" className="translation-button translation-button-primary" disabled={!dirty}>
              {saving ? t('translation_saving') : t('save')}
            </button>
            {currentProfile && currentProfile.id !== settings?.active && (
              <button type="button" className="translation-button" onClick={() => void activateProfile(currentProfile.id).catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)))}>{t('translation_use_profile')}</button>
            )}
            {currentProfile && (
              <button type="button" className="translation-button translation-button-subtle" onClick={() => void deleteProfile(currentProfile.id).then(() => { setPicked(false); setDirty(false); }).catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)))}>{t('translation_delete_profile')}</button>
            )}
            {saved && <span className="translation-saved" role="status">{t('translation_saved')}</span>}
          </div>
        </fieldset>
      </form>
      {error && <div className="translation-error" role="alert"><p>{error}</p><p>{t('translation_save_error_help')}</p></div>}
      <p className="translation-description">{t('translation_chat_setup_help')}</p>
    </div>
  );
};
