import { For, Show } from 'solid-js';
import { t } from '../../../i18n';
import { useDownloadStore, type DownloadItemInfo } from '../../../store/downloadStore';

const ItemRow = (props: { item: DownloadItemInfo; kind: 'active' | 'queued' }) => (
  <div class="settings-item">
    <div class="settings-item-label">
      <div class={`settings-item-title downloads-item-${props.kind}`}>
        <div class={props.kind === 'active' ? 'download-item-spinner' : 'download-item-dot'} />
        Chat {props.item.chatId} / msg {props.item.messageId}
      </div>
    </div>
  </div>
);

export const DownloadsSection = () => {
  const d = useDownloadStore();
  const total = () => d.active + d.queued;
  return (
    <div class="settings-content">
      <h2>{t('downloads')}</h2>
      <div class="settings-group">
        <h3>{t('status')}</h3>
        <div class="downloads-stats-grid">
          <div class="downloads-stat-card">
            <span class="downloads-stat-value stat-active">{d.active}</span>
            <span class="downloads-stat-label">{t('active')}</span>
          </div>
          <div class="downloads-stat-card">
            <span class="downloads-stat-value stat-queued">{d.queued}</span>
            <span class="downloads-stat-label">{t('queued')}</span>
          </div>
          <div class="downloads-stat-card">
            <span class="downloads-stat-value stat-done">{d.completed}</span>
            <span class="downloads-stat-label">{t('completed')}</span>
          </div>
          <Show when={d.failed > 0}>
            <div class="downloads-stat-card">
              <span class="downloads-stat-value stat-failed">{d.failed}</span>
              <span class="downloads-stat-label">{t('failed')}</span>
            </div>
          </Show>
        </div>
      </div>

      <Show when={d.activeItems.length > 0}>
        <div class="settings-group">
          <h3>{t('downloading')}</h3>
          <For each={d.activeItems}>{(item) => <ItemRow item={item} kind="active" />}</For>
        </div>
      </Show>

      <Show when={d.queuedItems.length > 0}>
        <div class="settings-group">
          <h3>{t('queue')} ({d.queued})</h3>
          <For each={d.queuedItems}>{(item) => <ItemRow item={item} kind="queued" />}</For>
          <Show when={d.queued > 20}>
            <div class="settings-item">
              <div class="settings-item-label">
                <div class="settings-item-description">+{d.queued - 20} more in queue</div>
              </div>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={total() === 0 && d.completed === 0}>
        <p class="settings-placeholder">{t('no_downloads')}</p>
      </Show>
      <Show when={total() === 0 && d.completed > 0}>
        <p class="settings-placeholder">{t('all_downloads_completed')}</p>
      </Show>
    </div>
  );
};
