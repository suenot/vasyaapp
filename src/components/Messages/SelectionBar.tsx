import { Show } from 'solid-js';
import { useSelectionStore } from '../../store/selectionStore';
import { t } from '../../i18n';
import './SelectionBar.css';

interface SelectionBarProps {
  onForward: (ids: number[]) => void;
  onDelete: (ids: number[]) => void;
  onCopy: (ids: number[]) => void;
}

export function SelectionBar(props: SelectionBarProps) {
  const selection = useSelectionStore();
  const count = () => selection.selectedMessageIds.size;
  const ids = () => Array.from(selection.selectedMessageIds);

  return (
    <Show when={count() > 0}>
    <div class="selection-bar">
      <button class="selection-bar-close" onClick={() => useSelectionStore.getState().exitSelectionMode()} title={t('cancel')}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>

      <span class="selection-bar-count">{count()} selected</span>

      <div class="selection-bar-actions">
        <button class="selection-bar-btn" onClick={() => props.onCopy(ids())} title={t('msg_copy')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
          </svg>
        </button>
        <button class="selection-bar-btn" onClick={() => props.onForward(ids())} title={t('msg_forward')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 17 20 12 15 7" />
            <path d="M4 18v-2a4 4 0 014-4h12" />
          </svg>
        </button>
        <button class="selection-bar-btn selection-bar-btn-delete" onClick={() => props.onDelete(ids())} title={t('msg_delete')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
          </svg>
        </button>
      </div>
    </div>
    </Show>
  );
}
