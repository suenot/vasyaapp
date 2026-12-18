import { createMemo, createSignal, For, Show } from 'solid-js';
import { t } from '../../../i18n';
import { useFolderStore, BUILTIN_TAB_IDS, type ChatTypeFilter, type TabEntry } from '../../../store/folderStore';
import { useSettingsStore } from '../../../store/settingsStore';
import { Icon, type IconName } from '../../UI/Icon';
import { createPointerSort } from '../../../ui/sortable';
import { focusOnMount } from '../../../ui/focus';

const FOLDER_ICONS: IconName[] = [
  'folder', 'all', 'contacts', 'chats', 'favorites',
  'bitcoin', 'ethereum', 'trending-up', 'hash', 'book',
  'trophy', 'layers', 'archive',
];

const BUILTIN_LABELS: Record<string, string> = {
  all: 'all_chats',
  contacts: 'filter_contacts',
  chats: 'filter_chats',
  favorites: 'filter_favorites',
};

const isBuiltin = (tabId: string): boolean => (BUILTIN_TAB_IDS as readonly string[]).includes(tabId);

/** Sortable drag-handle tab row */
const SortableTabItem = (props: {
  tab: TabEntry;
  label: string;
  icon?: string;
  builtin: boolean;
  dragging: boolean;
  onHandleDown: (e: PointerEvent) => void;
  onHandleKey: (e: KeyboardEvent) => void;
  onToggle: (visible: boolean) => void;
  onDelete?: () => void;
}) => (
  <div data-sort-id={props.tab.id} class="settings-item sortable-tab-item" style={{ 'opacity': props.dragging ? '0.5' : '1' }}>
    <div class="drag-handle" role="button" tabindex="0" aria-label={props.label} onPointerDown={props.onHandleDown} onKeyDown={props.onHandleKey}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="8" y1="6" x2="16" y2="6" /><line x1="8" y1="12" x2="16" y2="12" /><line x1="8" y1="18" x2="16" y2="18" />
      </svg>
    </div>
    <label class="tab-toggle-label">
      <input type="checkbox" checked={props.tab.visible} onChange={(e) => props.onToggle(e.currentTarget.checked)} />
      <Show when={props.icon}>{(icon) => <Icon name={icon()} size={18} class="filter-icon" style={{ 'opacity': '0.6' }} />}</Show>
      <span class="settings-item-title">{props.label}</span>
      <Show when={props.builtin}><span class="tab-badge builtin">built-in</span></Show>
    </label>
    <Show when={props.onDelete}>
      {(onDelete) => (
        <button class="icon-button delete-folder" style={{ 'color': '#e74c3c', 'margin-left': 'auto' }} onClick={() => onDelete()()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
          </svg>
        </button>
      )}
    </Show>
  </div>
);

export const FoldersSection = () => {
  const fs = useFolderStore();
  const settings = useSettingsStore();
  const folders = () => useFolderStore.getState();
  const [editing, setEditing] = createSignal(false);
  const [newName, setNewName] = createSignal('');
  const [chatTypes, setChatTypes] = createSignal<ChatTypeFilter[]>([]);
  const [icon, setIcon] = createSignal<string>('folder');

  const chatTypeOptions = (): { type: ChatTypeFilter; label: string }[] => [
    { type: 'contacts', label: t('filter_contacts') },
    { type: 'groups', label: t('chat_type_group') },
    { type: 'channels', label: t('chat_type_channel') },
    { type: 'bots', label: 'Bots' },
  ];
  const toggleChatType = (type: ChatTypeFilter) =>
    setChatTypes((prev) => (prev.includes(type) ? prev.filter((ct) => ct !== type) : [...prev, type]));

  const createFolder = () => {
    if (!newName().trim()) return;
    folders().addFolder({
      name: newName(),
      icon: icon(),
      includedChatTypes: chatTypes(),
      excludedChatTypes: [],
      includedChatIds: [],
      excludedChatIds: [],
    });
    setNewName('');
    setChatTypes([]);
    setIcon('folder');
    setEditing(false);
  };

  const tabInfo = (tabId: string) => {
    const builtinLabel = BUILTIN_LABELS[tabId];
    if (builtinLabel) return { label: t(builtinLabel as any) || tabId, icon: tabId };
    const folder = fs.folders.find((f) => f.id === tabId);
    return { label: folder?.name ?? tabId, icon: folder?.icon ?? 'folder' };
  };

  // Only tabs that still exist: built-ins plus current folders.
  const currentTabs = createMemo(() => {
    const valid = new Set<string>([...BUILTIN_TAB_IDS, ...fs.folders.map((f) => f.id)]);
    return fs.tabs.filter((tab) => valid.has(tab.id));
  });

  let listEl: HTMLDivElement | undefined;
  const sort = createPointerSort({
    list: () => listEl,
    ids: () => currentTabs().map((tab) => tab.id),
    commit: (ids) => folders().reorderTabs(ids),
  });
  const shownTabs = createMemo(() => sort.arrange(currentTabs(), (tab) => tab.id));

  const onHandleKey = (id: string, e: KeyboardEvent) => {
    const delta = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!delta) return;
    e.preventDefault();
    e.stopPropagation();
    if (sort.nudge(id, delta)) {
      requestAnimationFrame(() => listEl?.querySelector<HTMLElement>(`[data-sort-id="${CSS.escape(id)}"] .drag-handle`)?.focus());
    }
  };

  return (
    <div class="settings-content">
      <h2>{t('nav_folders')}</h2>

      {/* Layout Selection */}
      <div class="settings-group">
        <h3>{t('folder_layout' as any)}</h3>
        <div class="stt-provider-options" style={{ 'margin-top': '12px' }}>
          <label class={`stt-provider-option ${settings.folderLayout === 'horizontal' ? 'active' : ''}`}>
            <input type="radio" name="folder-layout" value="horizontal" checked={settings.folderLayout === 'horizontal'} onChange={() => useSettingsStore.getState().setFolderLayout('horizontal')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name">{t('folder_layout_horizontal' as any)}</div>
            </div>
          </label>
          <label class={`stt-provider-option ${settings.folderLayout === 'vertical' ? 'active' : ''}`}>
            <input type="radio" name="folder-layout" value="vertical" checked={settings.folderLayout === 'vertical'} onChange={() => useSettingsStore.getState().setFolderLayout('vertical')} />
            <div class="stt-provider-info">
              <div class="stt-provider-name">{t('folder_layout_vertical' as any)}</div>
            </div>
          </label>
        </div>
      </div>

      {/* Tab visibility & ordering */}
      <div class="settings-group">
        <h3>{t('tabs_order_title' as any) || 'Tabs'}</h3>
        <p class="settings-item-description" style={{ 'margin-bottom': '12px' }}>
          {t('tabs_order_desc' as any) || 'Drag to reorder, toggle to show/hide'}
        </p>

        <div class="folders-list" ref={(el) => { listEl = el; }}>
          <For each={shownTabs()} keyed={(tab) => tab.id}>
            {(tab) => {
              const id = tab().id;
              const info = () => tabInfo(id);
              return (
                <SortableTabItem
                  tab={tab()}
                  label={info().label}
                  icon={info().icon}
                  builtin={isBuiltin(id)}
                  dragging={sort.dragging() === id}
                  onHandleDown={(e) => sort.start(id, e)}
                  onHandleKey={(e) => onHandleKey(id, e)}
                  onToggle={(visible) => folders().setTabVisible(id, visible)}
                  onDelete={isBuiltin(id) ? undefined : () => {
                    if (confirm(t('delete_folder_confirm' as any))) folders().deleteFolder(id);
                  }}
                />
              );
            }}
          </For>
        </div>
      </div>

      {/* Create new folder */}
      <div class="settings-group">
        <div class="settings-header-row" style={{ 'display': 'flex', 'justify-content': 'space-between', 'align-items': 'center', 'margin-bottom': '16px' }}>
          <h3>{t('folders_title')}</h3>
          <Show when={!editing()}>
            <button class="text-button" onClick={() => setEditing(true)}>
              + {t('create_new_folder')}
            </button>
          </Show>
        </div>

        <Show when={editing()}>
          <div class="folder-edit-box">
            <div class="input-group">
              <label class="settings-item-title">{t('folder_name')}</label>
              <input
                ref={focusOnMount}
                type="text"
                class="stt-language-select"
                style={{ 'margin': '8px 0 16px', 'width': '100%' }}
                value={newName()}
                onInput={(e) => setNewName(e.currentTarget.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') createFolder(); }}
                placeholder={t('folder_name')}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
              />
            </div>

            <div class="input-group">
              <label class="settings-item-title">{t('choose_icon' as any)}</label>
              <div class="chat-type-chips" style={{ 'margin-top': '8px' }}>
                <For each={FOLDER_ICONS}>
                  {(name) => (
                    <button class={`type-chip icon-chip ${icon() === name ? 'active' : ''}`} onClick={() => setIcon(name)} title={name}>
                      <Icon name={name} size={20} />
                    </button>
                  )}
                </For>
              </div>
            </div>

            <div class="input-group">
              <label class="settings-item-title">{t('chat_types')}</label>
              <div class="chat-type-chips">
                <For each={chatTypeOptions()}>
                  {(opt) => (
                    <button class={`type-chip ${chatTypes().includes(opt.type) ? 'active' : ''}`} onClick={() => toggleChatType(opt.type)}>
                      {opt.label}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <div class="folder-actions">
              <button class="settings-nav-item logout-button" style={{ 'display': 'inline-flex', 'padding': '8px 24px', 'width': 'auto' }} onClick={() => setEditing(false)}>{t('cancel')}</button>
              <button class="stt-model-download-btn" onClick={createFolder} disabled={!newName().trim()}>
                {t('save_folder')}
              </button>
            </div>
          </div>
        </Show>
      </div>
    </div>
  );
};
