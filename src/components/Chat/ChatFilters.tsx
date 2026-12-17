import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { currentLanguage, t, type TranslationKey } from '../../i18n';
import { useFolderStore, BUILTIN_TAB_IDS } from '../../store/folderStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Icon } from '../UI/Icon';

interface ChatFiltersProps {
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  unreadCounts?: Record<string, number>;
  onReadAll?: (folderId: string) => void;
  onMuteAll?: (folderId: string) => void;
}

const BUILTIN_LABELS: Record<string, TranslationKey> = {
  all: 'filter_all',
  contacts: 'filter_contacts',
  chats: 'filter_chats',
  favorites: 'filter_favorites',
};

interface ContextMenuState {
  x: number;
  y: number;
  tabId: string;
}

const isCustomFolder = (tabId: string) => !(BUILTIN_TAB_IDS as readonly string[]).includes(tabId);

export const ChatFilters = (props: ChatFiltersProps) => {
  const folderState = useFolderStore();
  const settings = useSettingsStore();
  const [contextMenu, setContextMenu] = createSignal<ContextMenuState | null>(null);
  let menu: HTMLDivElement | undefined;
  let bar: HTMLDivElement | undefined;
  const [fade, setFade] = createSignal({ left: false, right: false });
  const folderLayout = () => settings.folderLayout;
  const horizontal = () => folderLayout() === 'horizontal';

  // Build visible tabs from store order
  const visibleTabs = createMemo(() => {
    const allValidIds = new Set<string>([...BUILTIN_TAB_IDS, ...folderState.folders.map((f) => f.id)]);
    return folderState.tabs.filter((tab) => tab.visible && allValidIds.has(tab.id));
  });
  const tabsKey = createMemo(() => visibleTabs().map((tab) => tab.id).join(','));

  // Tabs that do not fit scroll sideways; fade the edge that hides more tabs
  // (physical side, so it follows right-to-left layouts too).
  const updateFade = () => {
    const el = bar;
    if (!el || !horizontal()) {
      setFade((f) => (f.left || f.right ? { left: false, right: false } : f));
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    const rtl = getComputedStyle(el).direction === 'rtl';
    const hiddenStart = pos > 1;
    const hiddenEnd = pos < max - 1;
    const left = rtl ? hiddenEnd : hiddenStart;
    const right = rtl ? hiddenStart : hiddenEnd;
    setFade((f) => (f.left === left && f.right === right ? f : { left, right }));
  };

  createEffect(
    () => [horizontal(), tabsKey(), currentLanguage(), props.unreadCounts] as const,
    () => {
      const el = bar;
      if (!el) return;
      updateFade();
      const ro = new ResizeObserver(updateFade);
      ro.observe(el);
      Array.from(el.children).forEach((child) => ro.observe(child));
      return () => ro.disconnect();
    },
  );

  createEffect(
    () => [props.activeFilter, tabsKey()] as const,
    () => {
      const active = bar?.querySelector<HTMLElement>('.filter-button.active');
      active?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    },
  );

  // A mouse wheel scrolls the tab row sideways.
  const handleWheel = (e: WheelEvent & { currentTarget: HTMLDivElement }) => {
    const el = e.currentTarget;
    if (!horizontal() || el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    el.scrollLeft += getComputedStyle(el).direction === 'rtl' ? -delta : delta;
  };

  const getTabInfo = (tabId: string) => {
    const builtinLabel = BUILTIN_LABELS[tabId];
    if (builtinLabel) {
      return {
        label: t(builtinLabel) || tabId,
        title: tabId === 'all' ? t('all_chats') : t(builtinLabel) || tabId,
        icon: tabId,
      };
    }
    const folder = folderState.folders.find((f) => f.id === tabId);
    return {
      label: folder?.name ?? tabId,
      title: folder?.name ?? tabId,
      icon: folder?.icon ?? 'folder',
    };
  };

  const handleContextMenu = (e: MouseEvent, tabId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, tabId });
  };

  createEffect(
    () => contextMenu() !== null,
    (open) => {
      if (!open) return;
      const handleClick = (e: MouseEvent) => {
        if (menu && !menu.contains(e.target as Node)) setContextMenu(null);
      };
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setContextMenu(null); }
      };
      document.addEventListener('mousedown', handleClick);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleClick);
        document.removeEventListener('keydown', handleKeyDown);
      };
    },
  );

  const handleReadAll = () => {
    const menuState = contextMenu();
    if (menuState && props.onReadAll) props.onReadAll(menuState.tabId);
    setContextMenu(null);
  };

  const handleMuteAll = () => {
    const menuState = contextMenu();
    if (menuState && props.onMuteAll) props.onMuteAll(menuState.tabId);
    setContextMenu(null);
  };

  const handleDeleteFolder = () => {
    const menuState = contextMenu();
    if (menuState && isCustomFolder(menuState.tabId)) {
      if (confirm(t('delete_folder_confirm'))) {
        useFolderStore.getState().deleteFolder(menuState.tabId);
      }
    }
    setContextMenu(null);
  };

  return (
    <>
      <div
        ref={(el) => { bar = el; }}
        class={`chat-filters ${folderLayout()}${fade().left ? ' fade-left' : ''}${fade().right ? ' fade-right' : ''}`}
        onScroll={updateFade}
        onWheel={handleWheel}
      >
        <For each={visibleTabs()} keyed={(tab) => tab.id}>
          {(tab) => {
            const info = createMemo(() => getTabInfo(tab().id));
            const unread = () => props.unreadCounts?.[tab().id] ?? 0;
            return (
              <button
                class={`filter-button ${props.activeFilter === tab().id ? 'active' : ''}`}
                onClick={() => props.onFilterChange(tab().id)}
                onContextMenu={(e) => handleContextMenu(e, tab().id)}
                title={info().title}
              >
                <span class="filter-icon-wrapper">
                  <Show when={folderLayout() === 'vertical'}><Icon name={info().icon} size={24} class="filter-icon" /></Show>
                  <Show when={unread() > 0}>
                    <span class="folder-unread-badge">
                      {unread() > 99 ? '99+' : unread()}
                    </span>
                  </Show>
                </span>
                <span class="filter-label">{info().label}</span>
              </button>
            );
          }}
        </For>
      </div>

      <Show when={contextMenu()}>
        {(menuState) => (
          <div
            ref={(el) => { menu = el; }}
            class="context-menu"
            style={{
              'position': 'fixed',
              'top': `${menuState().y}px`,
              'left': `${menuState().x}px`,
              'z-index': 10000,
            }}
          >
            <Show when={isCustomFolder(menuState().tabId)}>
              <button class="context-menu-item" onClick={() => setContextMenu(null)}>
                <span class="context-menu-icon">✏️</span>
                {t('edit_folder')}
              </button>
              <button class="context-menu-item" onClick={() => setContextMenu(null)}>
                <span class="context-menu-icon">➕</span>
                {t('add_chats')}
              </button>
            </Show>
            <button class="context-menu-item" onClick={handleReadAll}>
              <span class="context-menu-icon">✓</span>
              {t('read_all')}
            </button>
            <button class="context-menu-item" onClick={handleMuteAll}>
              <span class="context-menu-icon">🔇</span>
              {t('mute_all')}
            </button>
            <Show when={isCustomFolder(menuState().tabId)}>
              <div class="context-menu-separator" />
              <button class="context-menu-item destructive" onClick={handleDeleteFolder}>
                <span class="context-menu-icon">🗑</span>
                {t('delete_folder')}
              </button>
            </Show>
          </div>
        )}
      </Show>
    </>
  );
};
