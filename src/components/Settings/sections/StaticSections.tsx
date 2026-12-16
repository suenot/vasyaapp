import { t } from '../../../i18n';

const LinkRow = (props: { title: string; description?: string }) => (
  <div class="settings-item clickable">
    <div class="settings-item-label">
      <div class="settings-item-title">{props.title}</div>
      {props.description !== undefined && <div class="settings-item-description">{props.description}</div>}
    </div>
    <div class="settings-item-arrow">›</div>
  </div>
);

const PlainToggle = (props: { title: string; checked?: boolean }) => (
  <div class="settings-item toggle">
    <div class="settings-item-label"><div class="settings-item-title">{props.title}</div></div>
    <label class="toggle-switch"><input type="checkbox" checked={props.checked} /><span class="toggle-slider"></span></label>
  </div>
);

export const PrivacySection = () => (
  <div class="settings-content">
    <h2>{t('privacy_security')}</h2>
    <div class="settings-group">
      <h3>{t('privacy')}</h3>
      <LinkRow title={t('phone_number')} description={t('my_contacts')} />
      <LinkRow title={t('last_seen')} description={t('everybody')} />
      <LinkRow title={t('profile_photo')} description={t('everybody')} />
    </div>
    <div class="settings-group">
      <h3>{t('security')}</h3>
      <LinkRow title={t('active_sessions')} />
      <PlainToggle title={t('two_step_verification')} />
    </div>
  </div>
);

export const DataSection = () => (
  <div class="settings-content">
    <h2>{t('data_storage')}</h2>
    <div class="settings-group">
      <h3>{t('storage_usage')}</h3>
      <LinkRow title={t('manage_storage')} description={t('clear_cache')} />
      <LinkRow title={t('network_usage')} />
    </div>
    <div class="settings-group">
      <h3>{t('auto_media_download')}</h3>
      <PlainToggle title={t('photos')} checked />
      <PlainToggle title={t('videos')} />
      <PlainToggle title={t('files')} />
    </div>
  </div>
);

export const DevicesSection = () => (
  <div class="settings-content">
    <h2>{t('nav_devices')}</h2>
    <p class="settings-placeholder">{t('feature_in_dev')}</p>
  </div>
);
