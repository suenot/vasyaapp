import { Chat } from '../../types/telegram';
import { t } from '../../i18n';
import { useChatSelectionStore, isBulkLeavable } from '../../store/chatSelectionStore';

interface Props {
  /** Chats currently shown (current folder + search), in list order. */
  visibleChats: Chat[];
  onLeave: () => void;
}

export const BulkLeaveBar = (props: Props) => {
  const selection = useChatSelectionStore();
  const { exit, selectMany, clear } = useChatSelectionStore.getState();
  const count = () => selection.ids.size;
  const channels = () => props.visibleChats.filter((c) => c.chatType === 'channel');
  const leavable = () => props.visibleChats.filter((c) => isBulkLeavable(c.chatType));

  return (
    <div class="bulk-bar">
      <div class="bulk-bar-top">
        <span class="bulk-bar-count">{t('bulk_selected', { n: String(count()) })}</span>
        <button class="bulk-bar-link" onClick={exit}>{t('cancel')}</button>
      </div>
      <div class="bulk-bar-actions">
        <button class="bulk-bar-chip" disabled={channels().length === 0} onClick={() => selectMany(channels().map((c) => c.id))}>
          {t('bulk_all_channels', { n: String(channels().length) })}
        </button>
        <button class="bulk-bar-chip" disabled={leavable().length === 0} onClick={() => selectMany(leavable().map((c) => c.id))}>
          {t('bulk_all_groups_channels', { n: String(leavable().length) })}
        </button>
        <button class="bulk-bar-chip" disabled={count() === 0} onClick={clear}>{t('bulk_clear')}</button>
      </div>
      <button class="bulk-bar-leave" disabled={count() === 0} onClick={() => props.onLeave()}>
        {t('bulk_leave', { n: String(count()) })}
      </button>
    </div>
  );
};
