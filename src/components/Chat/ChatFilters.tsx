import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation, TranslationKey } from '../../i18n';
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

export const ChatFilters = ({ activeFilter, onFilterChange, unreadCounts, onReadAll, onMuteAll }: ChatFiltersProps) => {
  const { t, language } = useTranslation();
  const folders = useFolderStore((s) => s.folders);
  const tabs = useFolderStore((s) => s.tabs);
  const deleteFolder = useFolderStore((s) => s.deleteFolder);
  const folderLayout = useSettingsStore((s) => s.folderLayout);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ left: false, right: false });
  const horizontal = folderLayout === 'horizontal';

  // Build visible tabs from store order
  const folderIds = new Set(folders.map(f => f.id));
  const allValidIds = new Set([...BUILTIN_TAB_IDS, ...folderIds]);
  const visibleTabs = tabs.filter(tab => tab.visible && allValidIds.has(tab.id));
  const tabsKey = visibleTabs.map(tab => tab.id).join(',');

  // Tabs that do not fit scroll sideways; fade the edge that hides more tabs
  // (physical side, so it follows right-to-left layouts too).
  const updateFade = useCallback(() => {
    const el = barRef.current;
    if (!el || !horizontal) {
      setFade(f => (f.left || f.right ? { left: false, right: false } : f));
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    const rtl = getComputedStyle(el).direction === 'rtl';
    const hiddenStart = pos > 1;
    const hiddenEnd = pos < max - 1;
    const left = rtl ? hiddenEnd : hiddenStart;
    const right = rtl ? hiddenStart : hiddenEnd;
    setFade(f => (f.left === left && f.right === right ? f : { left, right }));
  }, [horizontal]);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    updateFade();
    const ro = new ResizeObserver(updateFade);
    ro.observe(el);
    Array.from(el.children).forEach(child => ro.observe(child));
    return () => ro.disconnect();
  }, [updateFade, tabsKey, language, unreadCounts]);

  useEffect(() => {
    const active = barRef.current?.querySelector<HTMLElement>('.filter-button.active');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [activeFilter, tabsKey]);

  // A mouse wheel scrolls the tab row sideways.
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (!horizontal || el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    el.scrollLeft += getComputedStyle(el).direction === 'rtl' ? -delta : delta;
  };

  const getTabInfo = (tabId: string) => {
    const builtinLabel = BUILTIN_LABELS[tabId];
    if (builtinLabel) {
      const iconMap: Record<string, string> = {
        all: 'all',
        contacts: 'contacts',
        chats: 'chats',
        favorites: 'favorites',
      };
      return {
        label: t(builtinLabel) || tabId,
        title: tabId === 'all' ? t('all_chats') : t(builtinLabel) || tabId,
        icon: iconMap[tabId] || 'folder'
      };
    }
    const folder = folders.find(f => f.id === tabId);
    return {
      label: folder?.name ?? tabId,
      title: folder?.name ?? tabId,
      icon: folder?.icon ?? 'folder'
    };
  };

  const isCustomFolder = (tabId: string) => {
    return !(BUILTIN_TAB_IDS as readonly string[]).includes(tabId);
  };

  const handleContextMenu = useCallback((e: React.MouseEvent, tabId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, tabId });
  }, []);

  useEffect(() => {
    if (!contextMenu) return;

    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };

    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu]);

  const handleReadAll = () => {
    if (contextMenu && onReadAll) {
      onReadAll(contextMenu.tabId);
    }
    setContextMenu(null);
  };

  const handleMuteAll = () => {
    if (contextMenu && onMuteAll) {
      onMuteAll(contextMenu.tabId);
    }
    setContextMenu(null);
  };

  const handleDeleteFolder = () => {
    if (contextMenu && isCustomFolder(contextMenu.tabId)) {
      if (confirm(t('delete_folder_confirm'))) {
        deleteFolder(contextMenu.tabId);
      }
    }
    setContextMenu(null);
  };

  return (
    <>
      <div
        ref={barRef}
        className={`chat-filters ${folderLayout}${fade.left ? ' fade-left' : ''}${fade.right ? ' fade-right' : ''}`}
        onScroll={updateFade}
        onWheel={handleWheel}
      >
        {visibleTabs.map(tab => {
          const info = getTabInfo(tab.id);
          return (
            <button
              key={tab.id}
              className={`filter-button ${activeFilter === tab.id ? 'active' : ''}`}
              onClick={() => onFilterChange(tab.id)}
              onContextMenu={(e) => handleContextMenu(e, tab.id)}
              title={info.title}
            >
              <span className="filter-icon-wrapper">
                {folderLayout === 'vertical' && <Icon name={info.icon} size={24} className="filter-icon" />}
                {unreadCounts && unreadCounts[tab.id] > 0 && (
                  <span className="folder-unread-badge">
                    {unreadCounts[tab.id] > 99 ? '99+' : unreadCounts[tab.id]}
                  </span>
                )}
              </span>
              <span className="filter-label">{info.label}</span>
            </button>
          );
        })}
      </div>

      {contextMenu && (
        <div
          ref={menuRef}
          className="context-menu"
          style={{
            position: 'fixed',
            top: contextMenu.y,
            left: contextMenu.x,
            zIndex: 10000,
          }}
        >
          {isCustomFolder(contextMenu.tabId) && (
            <button className="context-menu-item" onClick={() => setContextMenu(null)}>
              <span className="context-menu-icon">✏️</span>
              {t('edit_folder')}
            </button>
          )}
          {isCustomFolder(contextMenu.tabId) && (
            <button className="context-menu-item" onClick={() => setContextMenu(null)}>
              <span className="context-menu-icon">➕</span>
              {t('add_chats')}
            </button>
          )}
          <button className="context-menu-item" onClick={handleReadAll}>
            <span className="context-menu-icon">✓</span>
            {t('read_all')}
          </button>
          <button className="context-menu-item" onClick={handleMuteAll}>
            <span className="context-menu-icon">🔇</span>
            {t('mute_all')}
          </button>
          {isCustomFolder(contextMenu.tabId) && (
            <>
              <div className="context-menu-separator" />
              <button className="context-menu-item destructive" onClick={handleDeleteFolder}>
                <span className="context-menu-icon">🗑</span>
                {t('delete_folder')}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
};
