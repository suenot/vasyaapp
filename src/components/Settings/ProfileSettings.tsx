import { createMemo, createSignal } from 'solid-js';
import { useAccountsStore } from '../../store/accountsStore';
import { t } from '../../i18n';
import './ProfileSettings.css';

interface ProfileSettingsProps {
  onClose: () => void;
}

export const ProfileSettings = (props: ProfileSettingsProps) => {
  const accounts = useAccountsStore();
  const activeAccount = createMemo(() => accounts.accounts.find((a) => a.id === accounts.activeAccountId));
  const initial = useAccountsStore.getState().getActiveAccount();

  const [firstName, setFirstName] = createSignal(initial?.userInfo?.first_name || '');
  const [lastName, setLastName] = createSignal(initial?.userInfo?.last_name || '');
  const [bio, setBio] = createSignal('');
  const [username, setUsername] = createSignal(initial?.userInfo?.username || '');

  const onClose = () => props.onClose();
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
              {activeAccount()?.userInfo?.first_name?.substring(0, 1)?.toUpperCase() || 'ME'}
            </div>
            <button class="profile-avatar-upload">{t('upload_photo')}</button>
          </div>

          <div class="profile-form">
            <div class="profile-form-group">
              <label for="firstName">{t('first_name')}</label>
              <input
                id="firstName"
                type="text"
                value={firstName()}
                onInput={(e) => setFirstName(e.currentTarget.value)}
                placeholder={t('first_name_placeholder')}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
              />
            </div>

            <div class="profile-form-group">
              <label for="lastName">{t('last_name')}</label>
              <input
                id="lastName"
                type="text"
                value={lastName()}
                onInput={(e) => setLastName(e.currentTarget.value)}
                placeholder={t('last_name_placeholder')}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
              />
            </div>

            <div class="profile-form-group">
              <label for="bio">{t('bio')}</label>
              <textarea
                id="bio"
                value={bio()}
                onInput={(e) => setBio(e.currentTarget.value)}
                placeholder={t('bio_placeholder')}
                rows={4}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
              />
            </div>

            <div class="profile-form-group">
              <label for="username">{t('username_label')}</label>
              <input
                id="username"
                type="text"
                value={username()}
                onInput={(e) => setUsername(e.currentTarget.value)}
                placeholder="@username"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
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
              <span class="profile-info-value">{activeAccount()?.userInfo?.phone || t('not_set')}</span>
            </div>
            <div class="profile-info-item">
              <span class="profile-info-label">{t('account_id')}</span>
              <span class="profile-info-value">{activeAccount()?.id || t('not_set')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
