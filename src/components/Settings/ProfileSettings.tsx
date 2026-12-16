import { useState } from 'react';
import { useAccountsStore } from '../../store/accountsStore';
import { useTranslation } from '../../i18n';
import './ProfileSettings.css';

interface ProfileSettingsProps {
  onClose: () => void;
}

export const ProfileSettings = ({ onClose }: ProfileSettingsProps) => {
  const { t } = useTranslation();
  const { getActiveAccount } = useAccountsStore();
  const activeAccount = getActiveAccount();

  const [firstName, setFirstName] = useState(activeAccount?.userInfo?.first_name || '');
  const [lastName, setLastName] = useState(activeAccount?.userInfo?.last_name || '');
  const [bio, setBio] = useState('');
  const [username, setUsername] = useState(activeAccount?.userInfo?.username || '');

  const handleSave = () => {
    onClose();
  };

  return (
    <div class="profile-settings-overlay" onClick={onClose}>
      <div class="profile-settings" onClick={(e) => e.stopPropagation()}>
        <header class="profile-settings-header">
          <button class="profile-back-button" onClick={onClose}>
            ‹
          </button>
          <h2>{t('edit_profile')}</h2>
          <button class="profile-save-button" onClick={handleSave}>
            {t('done')}
          </button>
        </header>

        <div class="profile-settings-content">
          <div class="profile-avatar-section">
            <div class="profile-avatar-large">
              {activeAccount?.userInfo?.first_name?.substring(0, 1)?.toUpperCase() || 'ME'}
            </div>
            <button class="profile-avatar-upload">{t('upload_photo')}</button>
          </div>

          <div class="profile-form">
            <div class="profile-form-group">
              <label for="firstName">{t('first_name')}</label>
              <input
                id="firstName"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={t('first_name_placeholder')}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
            </div>

            <div class="profile-form-group">
              <label for="lastName">{t('last_name')}</label>
              <input
                id="lastName"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder={t('last_name_placeholder')}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
            </div>

            <div class="profile-form-group">
              <label for="bio">{t('bio')}</label>
              <textarea
                id="bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={t('bio_placeholder')}
                rows={4}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
            </div>

            <div class="profile-form-group">
              <label for="username">{t('username_label')}</label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="@username"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck={false}
              />
              <span class="profile-form-hint">
                {t('username_hint')}
              </span>
            </div>
          </div>

          <div class="profile-info-section">
            <h3>{t('information')}</h3>
            <div class="profile-info-item">
              <span class="profile-info-label">{t('phone')}</span>
              <span class="profile-info-value">{activeAccount?.userInfo?.phone || t('not_set')}</span>
            </div>
            <div class="profile-info-item">
              <span class="profile-info-label">{t('account_id')}</span>
              <span class="profile-info-value">{activeAccount?.id || t('not_set')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
