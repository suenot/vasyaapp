import { createEffect, createMemo, createSignal, For, Show, type Accessor } from 'solid-js';
import { Portal } from '@solidjs/web';
import { invoke, convertFileSrc } from '../../transport';
import { useAccountsStore, type Account } from '../../store/accountsStore';
import { useRailStore } from '../../store/railStore';
import { useAddAccountStore } from '../../store/addAccountStore';
import {
  applyDrop, FOLDER_COLORS, folderLabel, folderOf, newFolderWith, nudge, placePages, takeOutOfFolder, ungroup, updateFolder,
  visibleRail, type RailFolderEntry, type RailItem, type RailLayout,
} from '../../store/railLayout';
import { activePageId, isPageRailId, pageById, pageIdOf, pageRailId, pages, setActivePageId } from '../../agent/pages';
import { removeAccountFromDevice } from '../../services/accountActions';
import { SERVICES, serviceInfo, serviceName, serviceOf, type ServiceKind } from '../../services/accountServices';
import { refreshProviderAccounts } from '../../services/providerAccounts';
import { AccountSettings } from '../Settings/AccountSettings';
import { ServiceIcon } from './ServiceIcon';
import { t } from '../../i18n';
import { bump, createRailDrag, flip } from './railDrag';
import './AccountSwitcher.css';

interface ContextMenu {
  item: RailItem;
  x: number;
  y: number;
}

interface FolderPopover {
  folderId: string;
  /** Distance from the rail's edge: from the left of the window, or from the right in a right-to-left layout. */
  x: number;
  rtl: boolean;
  y: number;
}

/** A popup beside the rail: from the left of the window, or from the right in a right-to-left layout. */
interface Anchor {
  x: number;
  y: number;
  rtl: boolean;
}

/** In a closed folder tile: up to four faces, or three and a count. */
const TILE_SLOTS = 4;

const newFolderId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const PlusIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"></line>
    <line x1="5" y1="12" x2="19" y2="12"></line>
  </svg>
);

const CollapseGlyph = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 15l6-6 6 6" />
  </svg>
);

const MenuIcon = (props: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={props.d} />
  </svg>
);

const ICON = {
  newFolder: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5zM12 11v6M9 14h6',
  takeOut: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5zM9 14h6',
  settings: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  open: 'M6 9l6 6 6-6',
  close: 'M18 15l-6-6-6 6',
  ungroup: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
};

const fullName = (account: Account | undefined) =>
  account ? [account.userInfo.first_name, account.userInfo.last_name].filter(Boolean).join(' ') : '';

/**
 * The left rail's accounts: avatars and folders of avatars. A folder is a tile of small faces when
 * closed (as on a phone home screen) and unfolds downwards into a tinted column when open. Drag an
 * account onto another to make a folder, into a folder to add it, between items to reorder;
 * folders drag as a whole. The order and folders are kept on the server (railSync).
 */
export const AccountSwitcher = () => {
  const store = useAccountsStore();
  const rail = useRailStore();
  const [avatars, setAvatars] = createSignal<Record<string, string>>({});
  const [contextMenu, setContextMenu] = createSignal<ContextMenu | null>(null);
  const [popover, setPopover] = createSignal<FolderPopover | null>(null);
  const [loggingOut, setLoggingOut] = createSignal<string | null>(null);
  const [addMenu, setAddMenu] = createSignal<Anchor | null>(null);
  const [adding, setAdding] = createSignal<ServiceKind | null>(null);
  let listEl: HTMLDivElement | undefined;
  let addButton: HTMLButtonElement | undefined;

  const accountById = createMemo(() => new Map(store.accounts.map((a) => [a.id, a as Account])));
  /** Everything the rail places: the accounts, then the agent's pages ('page:<id>'). */
  const railIds = () => [...store.accounts.map((a) => a.id), ...pages().map((p) => pageRailId(p.id))];
  const entries = createMemo(() => visibleRail(rail.layout, railIds()));
  const nameOf = (id: string) => (isPageRailId(id) ? pageById(pageIdOf(id))?.title ?? '' : fullName(accountById().get(id)));
  /** The rail item on screen: an agent page covers the account it was opened over. */
  const activeRailId = () => {
    const page = activePageId();
    return page ? pageRailId(page) : store.activeAccountId;
  };

  // A page the agent puts into a group lands in that account's folder (or the folder of that name).
  createEffect(
    () => (rail.ready ? pages().map((p) => p.id + '\n' + p.group).join('\t') + '|' + store.accounts.map((a) => a.id).join(',') : null),
    (key) => {
      if (key === null) return;
      const { layout, pageHints, setPlacement } = useRailStore.getState();
      const placed = placePages(layout, pages().map((p) => ({ railId: pageRailId(p.id), group: p.group })), pageHints);
      if (placed.layout !== layout || placed.hints !== pageHints) setPlacement(placed.layout, placed.hints);
    },
  );

  // Fetch avatars only for accounts we don't already have, and only when the
  // *set* of accounts changes — switching the active account rebuilds the
  // account objects but not their ids, so this does not refetch every avatar.
  createEffect(
    () => store.accounts.map((a) => a.id).join(','),
    () => {
      const load = () => useAccountsStore.getState().accounts.forEach((acc) => {
        if (avatars()[acc.id]) return;
        invoke<string | null>('get_my_avatar', { accountId: acc.id })
          .then((path) => {
            if (path) {
              setAvatars((prev) => ({ ...prev, [acc.id]: path }));
            }
          })
          .catch(() => { });
      });
      load();
      // Once more shortly after: a messenger link that was still reconnecting answers "no picture" at first.
      const retry = setTimeout(load, 8000);
      return () => clearTimeout(retry);
    },
  );

  createEffect(
    () => contextMenu() !== null,
    (open) => {
      if (!open) return;
      const handler = () => setContextMenu(null);
      window.addEventListener('click', handler);
      return () => window.removeEventListener('click', handler);
    },
  );

  /** Closes a popup on a press outside `inside` or on Escape. */
  const dismissable = (open: () => boolean, inside: string, close: () => void) =>
    createEffect(open, (isOpen) => {
      if (!isOpen) return;
      const outside = (e: PointerEvent) => {
        if (!(e.target as Element | null)?.closest(inside)) close();
      };
      const key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') close();
      };
      window.addEventListener('pointerdown', outside, true);
      window.addEventListener('keydown', key);
      return () => {
        window.removeEventListener('pointerdown', outside, true);
        window.removeEventListener('keydown', key);
      };
    });

  dismissable(() => popover() !== null, '.rail-folder-popover', () => setPopover(null));
  // The + button is inside too, so a second press on it closes the menu instead of reopening it.
  dismissable(() => addMenu() !== null, '.rail-add-menu, .account-circle.add-account', () => setAddMenu(null));

  /** Applies a layout change; moved items glide to their new places. */
  const commit = (change: (layout: RailLayout, ids: string[]) => RailLayout, from?: { key: string; rect: DOMRect }) => {
    const { layout, setLayout } = useRailStore.getState();
    const next = change(layout, railIds());
    if (next === layout && !from) return;
    flip(listEl, () => setLayout(next), from);
  };

  const setFolder = (folderId: string, patch: Parameters<typeof updateFolder>[2]) => {
    const { layout, setLayout } = useRailStore.getState();
    setLayout(updateFolder(layout, folderId, patch));
  };

  const afterPaint = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));
  const railEl = (key: string) => listEl?.querySelector<HTMLElement>(`[data-rail-key="${key}"]`);

  const drag = createRailDrag({
    list: () => listEl,
    drop: (item, drop, from) => {
      const key = (item.kind === 'account' ? 'a:' : 'f:') + item.id;
      const folderId = newFolderId();
      commit((layout, ids) => applyDrop(layout, ids, item, drop, folderId), { key, rect: from });
      if (drop.at === 'into') afterPaint(() => bump(railEl('f:' + drop.folder)?.querySelector('.rail-folder-tile')));
      // A new folder asks for its name at once: "Work", "Home".
      if (drop.at === 'merge') openSettings(folderId);
    },
    open: (folderId) => setFolder(folderId, { open: true }),
    menu: (item, x, y) => setContextMenu({ item, x, y }),
  });

  const handleSwitch = (accountId: string) => {
    setActivePageId(null);
    if (accountId === store.activeAccountId) return;
    useAccountsStore.getState().setActiveAccount(accountId);
  };

  const handleAddAccount = () => {
    useAccountsStore.getState().clearActiveAccount();
  };

  /** Beside the rail, level with `el`. */
  const besideRail = (el: HTMLElement): Anchor => {
    const r = el.getBoundingClientRect();
    const railBox = el.closest('.app-rail')?.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === 'rtl';
    const x = rtl ? window.innerWidth - (railBox?.left ?? r.left) + 10 : (railBox?.right ?? r.right) + 10;
    return { x, y: r.top, rtl };
  };

  /** Moves a popup up when it would run past the bottom of the window. */
  const keepInView = (el: HTMLElement) => {
    requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 8) el.style.top = Math.max(8, window.innerHeight - 8 - r.height) + 'px';
    });
  };

  const toggleAddMenu = () => {
    if (addMenu()) return setAddMenu(null);
    setContextMenu(null);
    setPopover(null);
    if (addButton) setAddMenu(besideRail(addButton));
  };

  const pickService = (kind: ServiceKind) => {
    setAddMenu(null);
    if (kind === 'telegram') useAddAccountStore.getState().setTelegramLogin('rail');
    else setAdding(kind);
  };

  /** Arrow keys walk the menu's items. */
  const menuKeys = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };

  const openMenu = (e: MouseEvent, item: RailItem) => {
    e.preventDefault();
    if (drag.state() || drag.busy()) return;
    let { clientX: x, clientY: y } = e;
    if (x === 0 && y === 0) {
      // Opened from the keyboard: put it next to the item.
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      [x, y] = [r.right + 6, r.top];
    }
    setPopover(null);
    setContextMenu({ item, x, y });
  };

  const placeMenu = (el: HTMLElement) => {
    requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 8) el.style.top = Math.max(8, window.innerHeight - 8 - r.height) + 'px';
      if (r.right > window.innerWidth - 8) el.style.left = Math.max(8, window.innerWidth - 8 - r.width) + 'px';
    });
  };

  const handleLogout = async (accountId: string) => {
    setContextMenu(null);
    const account = useAccountsStore.getState().accounts.find((a) => a.id === accountId);
    if (!account || !window.confirm(t(serviceInfo(serviceOf(account)).removeConfirmKey, { name: account.userInfo.first_name }))) return;
    setLoggingOut(accountId);
    try {
      await removeAccountFromDevice(account);
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setLoggingOut(null);
    }
  };

  const openSettings = (folderId: string) => {
    setContextMenu(null);
    afterPaint(() => {
      const head = listEl?.querySelector<HTMLElement>(`[data-rail-head="${folderId}"]`);
      const railBox = listEl?.closest('.app-rail')?.getBoundingClientRect();
      if (!head) return;
      const r = head.getBoundingClientRect();
      const rtl = getComputedStyle(head).direction === 'rtl';
      const x = rtl ? window.innerWidth - (railBox?.left ?? r.left) + 10 : (railBox?.right ?? r.right) + 10;
      setPopover({ folderId, x, rtl, y: Math.min(r.top - 6, window.innerHeight - 150) });
    });
  };

  const newFolder = (accountId: string) => {
    setContextMenu(null);
    const folderId = newFolderId();
    commit((layout, ids) => newFolderWith(layout, ids, accountId, folderId));
    openSettings(folderId);
  };

  const keyNudge = (e: KeyboardEvent, item: RailItem) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    commit((layout, ids) => nudge(layout, ids, item, e.key === 'ArrowUp' ? -1 : 1));
    const key = (item.kind === 'account' ? 'a:' : 'f:') + item.id;
    afterPaint(() => {
      const el = railEl(key);
      (item.kind === 'folder' ? el?.querySelector<HTMLElement>('[data-rail-head]') : el)?.focus();
    });
  };

  const PageIcon = (props: { railId: string }) => (
    <span class="rail-page-icon" aria-hidden="true">{pageById(pageIdOf(props.railId))?.icon ?? '•'}</span>
  );

  const Avatar = (props: { id: string }) => {
    if (isPageRailId(props.id)) return <PageIcon railId={props.id} />;
    const account = () => accountById().get(props.id);
    return (
      <Show
        when={avatars()[props.id]}
        fallback={<div class="avatar-placeholder">{(account()?.userInfo.first_name ?? '?').charAt(0).toUpperCase()}</div>}
      >
        {(path) => <img src={convertFileSrc(path())} alt="" class="avatar-image" draggable="false" />}
      </Show>
    );
  };

  /** One of the agent's pages: a rounded tile with its icon; it moves and groups like an account. */
  const PageButton = (props: { id: string; folder?: string }) => {
    const pageId = pageIdOf(props.id);
    const title = () => pageById(pageId)?.title ?? pageId;
    const key = () => 'a:' + props.id;
    const view = () => drag.state()?.view;
    const item = (): RailItem => ({ kind: 'account', id: props.id });
    return (
      <button
        class={`account-circle rail-page${activePageId() === pageId ? ' active' : ''}${drag.state()?.key === key() ? ' drag-source' : ''}${view()?.target === key() ? ' drop-merge' : ''}`}
        data-kind="page"
        data-rail-key={key()}
        data-flip={key()}
        data-folder={props.folder}
        onClick={() => setActivePageId(pageId)}
        onPointerDown={(e) => drag.press(e, item())}
        onContextMenu={(e) => openMenu(e, item())}
        onKeyDown={(e) => keyNudge(e, item())}
        title={title()}
        aria-label={title()}
        aria-current={activePageId() === pageId ? 'page' : undefined}
      >
        <PageIcon railId={props.id} />
      </button>
    );
  };

  const AccountButton = (props: { id: string; folder?: string }) => {
    if (isPageRailId(props.id)) return <PageButton id={props.id} folder={props.folder} />;
    const account = () => accountById().get(props.id);
    const key = () => 'a:' + props.id;
    const view = () => drag.state()?.view;
    return (
      <button
        class={`account-circle${props.id === activeRailId() ? ' active' : ''}${loggingOut() === props.id ? ' logging-out' : ''}${drag.state()?.key === key() ? ' drag-source' : ''}${view()?.target === key() ? ' drop-merge' : ''}`}
        data-kind={account()?.kind ?? 'telegram'}
        data-rail-key={key()}
        data-flip={key()}
        data-folder={props.folder}
        onClick={() => handleSwitch(props.id)}
        onPointerDown={(e) => drag.press(e, { kind: 'account', id: props.id })}
        onContextMenu={(e) => openMenu(e, { kind: 'account', id: props.id })}
        onKeyDown={(e) => keyNudge(e, { kind: 'account', id: props.id })}
        title={`${fullName(account())}${account()?.kind && account()?.kind !== 'telegram' ? ' (' + serviceName(account()!.kind!, t) + ')' : ''}`}
      >
        <Avatar id={props.id} />
      </button>
    );
  };

  const FolderView = (props: { folder: Accessor<RailFolderEntry> }) => {
    const folder = props.folder;
    const key = () => 'f:' + folder().id;
    const label = () => folderLabel(folder(), nameOf);
    const holdsActive = () => folder().accounts.includes(activeRailId() ?? '');
    const active = () => (holdsActive() ? accountById().get(activeRailId()!) : undefined);
    const tile = () => {
      const ids = folder().accounts;
      return ids.length > TILE_SLOTS ? { faces: ids.slice(0, TILE_SLOTS - 1), more: ids.length - (TILE_SLOTS - 1) } : { faces: ids, more: 0 };
    };
    const item = (): RailItem => ({ kind: 'folder', id: folder().id });
    return (
      <div
        class={`rail-folder${folder().open ? ' open' : ''}${drag.state()?.key === key() ? ' drag-source' : ''}${drag.state()?.view?.target === key() ? ' drop-into' : ''}`}
        data-rail-key={key()}
        data-flip={key()}
        data-color={folder().color}
        role="group"
        aria-label={label()}
      >
        <button
          class={`rail-folder-head${holdsActive() && !folder().open ? ' has-active' : ''}`}
          data-rail-head={folder().id}
          data-kind={active()?.kind ?? 'telegram'}
          aria-expanded={folder().open ? 'true' : 'false'}
          title={label()}
          onClick={() => setFolder(folder().id, { open: !folder().open })}
          onPointerDown={(e) => drag.press(e, item())}
          onContextMenu={(e) => openMenu(e, item())}
          onKeyDown={(e) => keyNudge(e, item())}
        >
          <span class="rail-folder-tile">
            <span class="rail-folder-grid" aria-hidden="true">
              <For each={tile().faces}>
                {(id) => (
                  <span class="rail-folder-face" data-kind={isPageRailId(id) ? 'page' : accountById().get(id)?.kind ?? 'telegram'}>
                    <Avatar id={id} />
                  </span>
                )}
              </For>
              <Show when={tile().more > 0}>
                <span class="rail-folder-face rail-folder-more">+{tile().more}</span>
              </Show>
            </span>
            {/* open: the folder's own name heads it, or a collapse arrow while it has none */}
            <span class="rail-folder-icon" aria-hidden="true">
              <Show when={folder().name.trim()} fallback={<CollapseGlyph />}>
                {(name) => <span class="rail-folder-title">{name()}</span>}
              </Show>
            </span>
          </span>
        </button>
        <Show when={!folder().open && folder().name.trim()}>
          {(name) => (
            <span class="rail-folder-caption" aria-hidden="true" onClick={() => setFolder(folder().id, { open: true })}>
              {name()}
            </span>
          )}
        </Show>
        <div class="rail-folder-body" inert={!folder().open}>
          <div class="rail-folder-inner">
            <div class="rail-folder-list">
              <For each={folder().accounts}>{(id) => <AccountButton id={id} folder={folder().id} />}</For>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const menuFolder = (item: RailItem) =>
    item.kind === 'folder' ? entries().find((e): e is RailFolderEntry => e.kind === 'folder' && e.id === item.id) : undefined;

  return (
    <Show
      when={store.accounts.length > 0}
      fallback={
        <div class="account-circles">
          <button
            class="account-circle add-account"
            onClick={handleAddAccount}
            title={t('add_account')}
          >
            <PlusIcon />
          </button>
        </div>
      }
    >
      <div class="account-circles">
        <div class="circles-group" ref={(el) => (listEl = el)}>
          <For each={entries()} keyed={(e) => (e.kind === 'account' ? 'a:' : 'f:') + e.id}>
            {(entry) => (
              <Show
                when={entry().kind === 'folder' ? (entry() as RailFolderEntry) : undefined}
                fallback={<AccountButton id={entry().id} />}
              >
                {(folder) => <FolderView folder={folder} />}
              </Show>
            )}
          </For>
          <button
            ref={(el) => (addButton = el)}
            class={`account-circle add-account${addMenu() ? ' open' : ''}`}
            onClick={toggleAddMenu}
            title={t('rail_add')}
            aria-label={t('rail_add')}
            aria-haspopup="menu"
            aria-expanded={addMenu() ? 'true' : 'false'}
          >
            <PlusIcon />
          </button>
        </div>

        <Show when={addMenu()}>
          {(pop) => (
            <div
              class="account-context-menu rail-add-menu"
              role="menu"
              aria-label={t('rail_add')}
              style={{ [pop().rtl ? 'right' : 'left']: `${pop().x}px`, top: `${pop().y}px` }}
              ref={(el) => {
                keepInView(el);
                requestAnimationFrame(() => el.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
              }}
              onKeyDown={menuKeys}
            >
              <For each={SERVICES}>
                {(kind) => (
                  <button class="account-context-menu-item rail-add-item" role="menuitem" onClick={() => pickService(kind)}>
                    <ServiceIcon kind={kind} />
                    <span class="rail-add-text">
                      <span class="rail-add-name">{serviceName(kind, t)}</span>
                      <span class="rail-add-hint">{t(serviceInfo(kind).hintKey)}</span>
                    </span>
                  </button>
                )}
              </For>
            </div>
          )}
        </Show>

        <Show when={adding()}>
          {(kind) => (
            <Portal>
              <AccountSettings
                initialSection="accounts"
                initialAdd={kind()}
                onClose={() => {
                  setAdding(null);
                  void refreshProviderAccounts();
                }}
              />
            </Portal>
          )}
        </Show>

        <Show when={drag.state()?.view?.line}>
          {(line) => (
            <div
              class="rail-drop-line"
              style={{ left: `${line().x - line().width / 2}px`, top: `${line().y - 1.5}px`, width: `${line().width}px` }}
            />
          )}
        </Show>

        <Show when={contextMenu()}>
          {(menu) => (
            <div
              class="account-context-menu"
              role="menu"
              ref={placeMenu}
              style={{ 'left': `${menu().x}px`, 'top': `${menu().y}px` }}
              onClick={(e) => e.stopPropagation()}
            >
              <Show
                when={menuFolder(menu().item)}
                fallback={(() => {
                  const accountId = menu().item.id;
                  const host = () => folderOf(entries(), accountId);
                  const others = () => entries().filter((e): e is RailFolderEntry => e.kind === 'folder' && e.id !== host()?.id);
                  return (
                    <>
                      <button class="account-context-menu-item" role="menuitem" onClick={() => newFolder(accountId)}>
                        <MenuIcon d={ICON.newFolder} />
                        {t('rail_folder_new')}
                      </button>
                      <For each={others()}>
                        {(f) => (
                          <button
                            class="account-context-menu-item"
                            role="menuitem"
                            onClick={() => {
                              setContextMenu(null);
                              commit((layout, ids) => applyDrop(layout, ids, { kind: 'account', id: accountId }, { at: 'into', folder: f.id }, ''));
                            }}
                          >
                            <span class="rail-folder-dot" data-color={f.color} aria-hidden="true" />
                            <span class="account-context-menu-label">{t('rail_folder_move_to', { name: folderLabel(f, nameOf) })}</span>
                          </button>
                        )}
                      </For>
                      <Show when={host()}>
                        <button
                          class="account-context-menu-item"
                          role="menuitem"
                          onClick={() => {
                            setContextMenu(null);
                            commit((layout, ids) => takeOutOfFolder(layout, ids, accountId));
                          }}
                        >
                          <MenuIcon d={ICON.takeOut} />
                          {t('rail_folder_remove')}
                        </button>
                      </Show>
                      <Show when={!isPageRailId(accountId)}>
                        <div class="account-context-menu-sep" role="separator" />
                        <button class="account-context-menu-item logout" role="menuitem" onClick={() => handleLogout(accountId)}>
                          <MenuIcon d={ICON.logout} />
                          {t(serviceInfo(serviceOf(store.accounts.find((a) => a.id === accountId) ?? {})).removeKey)}
                        </button>
                      </Show>
                    </>
                  );
                })()}
              >
                {(f) => (
                  <>
                    <button class="account-context-menu-item" role="menuitem" onClick={() => openSettings(f().id)}>
                      <MenuIcon d={ICON.settings} />
                      {t('rail_folder_settings')}
                    </button>
                    <button
                      class="account-context-menu-item"
                      role="menuitem"
                      onClick={() => {
                        setContextMenu(null);
                        setFolder(f().id, { open: !f().open });
                      }}
                    >
                      <MenuIcon d={f().open ? ICON.close : ICON.open} />
                      {t(f().open ? 'rail_folder_close' : 'rail_folder_open')}
                    </button>
                    <button
                      class="account-context-menu-item"
                      role="menuitem"
                      onClick={() => {
                        setContextMenu(null);
                        const id = f().id;
                        commit((layout) => ungroup(layout, id));
                      }}
                    >
                      <MenuIcon d={ICON.ungroup} />
                      {t('rail_folder_ungroup')}
                    </button>
                  </>
                )}
              </Show>
            </div>
          )}
        </Show>

        <Show when={popover()}>
          {(pop) => {
            const folder = () => entries().find((e): e is RailFolderEntry => e.kind === 'folder' && e.id === pop().folderId);
            return (
              <Show when={folder()}>
                {(f) => (
                  <div
                    class="rail-folder-popover"
                    role="dialog"
                    aria-label={t('rail_folder_settings')}
                    data-color={f().color}
                    style={{ [pop().rtl ? 'right' : 'left']: `${pop().x}px`, top: `${Math.max(8, pop().y)}px` }}
                  >
                    <input
                      class="rail-folder-name"
                      type="text"
                      maxlength={64}
                      value={f().name}
                      placeholder={folderLabel({ name: '', accounts: f().accounts }, nameOf) || t('rail_folder_name')}
                      aria-label={t('rail_folder_name')}
                      ref={(el) => requestAnimationFrame(() => el.focus())}
                      onInput={(e) => setFolder(f().id, { name: e.currentTarget.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setPopover(null);
                      }}
                    />
                    <div class="rail-folder-swatches" role="radiogroup" aria-label={t('rail_folder_color')}>
                      <For each={FOLDER_COLORS}>
                        {(color, index) => (
                          <button
                            class="rail-folder-swatch"
                            role="radio"
                            data-color={color}
                            aria-checked={f().color === color ? 'true' : 'false'}
                            aria-label={`${t('rail_folder_color')} ${index() + 1}`}
                            onClick={() => setFolder(f().id, { color })}
                          />
                        )}
                      </For>
                    </div>
                  </div>
                )}
              </Show>
            );
          }}
        </Show>
      </div>
    </Show>
  );
};
