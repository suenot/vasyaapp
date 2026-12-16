import { useState } from 'react';
import { useTranslation } from '../../i18n';
import './ApiSettings.css';

interface ApiSettingsProps {
  onSave: (apiId: string, apiHash: string) => void;
}

export const ApiSettings = ({ onSave }: ApiSettingsProps) => {
  const { t } = useTranslation();
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!apiId.trim() || !apiHash.trim()) {
      setError(t('api_fill_fields'));
      return;
    }

    const parsedApiId = parseInt(apiId);
    if (isNaN(parsedApiId)) {
      setError(t('api_id_number'));
      return;
    }

    onSave(apiId, apiHash);
  };

  return (
    <div class="api-settings-container">
      <div class="api-settings-card">
        <h1 class="api-settings-title">{t('api_setup_title')}</h1>

        <p class="api-settings-description">
          {t('api_setup_desc')}
          <br />
          {t('api_step_open')}{' '}
          <a
            href="https://my.telegram.org"
            target="_blank"
            rel="noopener noreferrer"
            class="api-settings-link"
          >
            my.telegram.org
          </a>
        </p>

        <form onSubmit={handleSubmit} class="api-settings-form">
          <div class="form-group">
            <label for="api-id" class="form-label">
              API ID
            </label>
            <input
              id="api-id"
              type="text"
              class="form-input"
              placeholder="12345678"
              value={apiId}
              onChange={(e) => setApiId(e.target.value)}
              autoFocus
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
          </div>

          <div class="form-group">
            <label for="api-hash" class="form-label">
              API Hash
            </label>
            <input
              id="api-hash"
              type="text"
              class="form-input"
              placeholder="abcdef1234567890abcdef1234567890"
              value={apiHash}
              onChange={(e) => setApiHash(e.target.value)}
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
          </div>

          {error && <div class="form-error">{error}</div>}

          <button type="submit" class="form-button">
            {t('api_save')}
          </button>
        </form>

        <div class="api-settings-help">
          <p class="help-title">{t('api_how_to')}:</p>
          <ol class="help-steps">
            <li>{t('api_step_open')} <a href="https://my.telegram.org" target="_blank" rel="noopener noreferrer">my.telegram.org</a></li>
            <li>{t('api_step_login')}</li>
            <li>{t('api_step_navigate')}</li>
            <li>{t('api_step_create')}</li>
            <li>{t('api_step_copy')}</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
