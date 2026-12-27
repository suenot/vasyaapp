import { createEffect, createMemo, createSignal, For, onCleanup, onSettled, Show, Switch, Match } from 'solid-js';
import { RowsSkeleton } from '../common/Skeleton';
import { invoke, convertFileSrc } from '../../transport';
import { t } from '../../i18n';
import { Chat } from '../../types/telegram';
import { focusOnMount } from '../../ui/focus';
import { isAutomationKind } from '../../transport/automationNetworks';
import { providerOf } from '../../transport/providerRegistry';
import { usePostStore } from '../../store/postStore';
import { DialogShell, useDialogChrome } from './DialogShell';
import { automationKinds, NewPostDialog, publishingAccounts } from './NewPostDialog';
import './NewChatDialog.css';

interface NewChatButtonProps {
  accountId?: string | null;
  onChatCreated?: (chatId: number) => void;
}

type DialogType = 'group' | 'secret' | 'channel' | 'post' | null;

const AVATAR_COLORS = [
  '#E17076', '#7BC862', '#E5CA77', '#65AADD',
  '#A695E7', '#EE7AE6', '#6EC9CB', '#FAA774',
];

function getAvatarColor(id: number): string {
  return AVATAR_COLORS[Math.abs(id) % AVATAR_COLORS.length];
}

function getInitial(title: string): string {
  return title.trim()[0]?.toUpperCase() || '?';
}

// --- Check icon for checkbox ---
const CheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

// --- Contact item component ---
interface ContactItemProps {
  contact: Chat;
  selected?: boolean;
  showCheckbox?: boolean;
  onClick: () => void;
}

const ContactItem = (props: ContactItemProps) => (
  <button
    class={`new-chat-dialog-contact${props.selected ? ' selected' : ''}`}
    onClick={() => props.onClick()}
  >
    <div class="new-chat-dialog-avatar-wrapper">
      <Show
        when={props.contact.avatarPath}
        fallback={
          <div
            class="new-chat-dialog-avatar new-chat-dialog-avatar-initial"
            style={{ 'background-color': getAvatarColor(props.contact.id) }}
          >
            {getInitial(props.contact.title)}
          </div>
        }
      >
        {(path) => (
          <img
            class="new-chat-dialog-avatar"
            src={convertFileSrc(path())}
            alt=""
          />
        )}
      </Show>
    </div>
    <div class="new-chat-dialog-info">
      <span class="new-chat-dialog-name">{props.contact.title}</span>
      <Show when={props.contact.username}>
        <span class="new-chat-dialog-username">@{props.contact.username}</span>
      </Show>
    </div>
    <Show when={props.showCheckbox}>
      <div class={`new-chat-dialog-checkbox${props.selected ? ' checked' : ''}`}>
        <CheckIcon />
      </div>
    </Show>
  </button>
);

// --- Shared dialog pieces ---

/** Contacts of an account, loaded once when the dialog opens. */
function createContacts(accountId: () => string) {
  const [contacts, setContacts] = createSignal<Chat[]>([]);
  const [loading, setLoading] = createSignal(true);
  let cancelled = false;
  onCleanup(() => { cancelled = true; });
  onSettled(() => {
    invoke<Chat[]>('get_contacts', { accountId: accountId() })
      .then((result) => { if (!cancelled) { setContacts(result); setLoading(false); } })
      .catch((err) => {
        console.error('Failed to load contacts:', err);
        if (!cancelled) setLoading(false);
      });
  });
  return { contacts, loading };
}

function filterContacts(contacts: Chat[], search: string): Chat[] {
  if (!search.trim()) return contacts;
  const q = search.toLowerCase();
  return contacts.filter(
    (c) => c.title.toLowerCase().includes(q) ||
      (c.username && c.username.toLowerCase().includes(q))
  );
}

interface ContactListProps {
  loading: boolean;
  contacts: Chat[];
  selectedIds?: Set<number>;
  showCheckbox?: boolean;
  onPick: (contact: Chat) => void;
}

const ContactList = (props: ContactListProps) => (
  <div class="new-chat-dialog-list">
    <Switch>
      <Match when={props.loading}>
        <RowsSkeleton />
      </Match>
      <Match when={props.contacts.length === 0}>
        <div class="new-chat-dialog-empty">{t('no_contacts_found')}</div>
      </Match>
      <Match when={true}>
        <For each={props.contacts} keyed={(c) => c.id}>
          {(contact) => (
            <ContactItem
              contact={contact()}
              selected={props.selectedIds?.has(contact().id)}
              showCheckbox={props.showCheckbox}
              onClick={() => props.onPick(contact())}
            />
          )}
        </For>
      </Match>
    </Switch>
  </div>
);

const SearchField = (props: { value: string; onInput: (value: string) => void }) => (
  <div class="new-chat-dialog-search-wrapper">
    <input
      class="new-chat-dialog-search"
      type="text"
      placeholder={t('search')}
      value={props.value}
      onInput={(e) => props.onInput(e.currentTarget.value)}
    />
  </div>
);

// =============================================================================
// Create Group Dialog
// =============================================================================
interface CreateDialogProps {
  accountId: string;
  onClose: () => void;
  onCreated: (chatId: number) => void;
}

const CreateGroupDialog = (props: CreateDialogProps) => {
  const [groupName, setGroupName] = createSignal('');
  const [selectedIds, setSelectedIds] = createSignal<Set<number>>(new Set());
  const [search, setSearch] = createSignal('');
  const [creating, setCreating] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const { contacts, loading } = createContacts(() => props.accountId);
  useDialogChrome(() => props.onClose());

  const filteredContacts = createMemo(() => filterContacts(contacts(), search()));
  const selectedContacts = createMemo(() => contacts().filter((c) => selectedIds().has(c.id)));

  const toggleContact = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    if (!groupName().trim() || creating()) return;
    setCreating(true);
    setError(null);
    try {
      const chatId = await invoke<number>('create_group', {
        accountId: props.accountId,
        title: groupName().trim(),
        userIds: Array.from(selectedIds()),
      });
      props.onCreated(chatId);
      props.onClose();
    } catch (err) {
      console.error('Failed to create group:', err);
      setError(String(err));
      setCreating(false);
    }
  };

  return (
    <DialogShell title={t('create_group_title')} onClose={() => props.onClose()}>
      {/* Group name input */}
      <div class="new-chat-dialog-body">
        <div class="new-chat-dialog-field">
          <label class="new-chat-dialog-label">{t('group_name')}</label>
          <input
            ref={focusOnMount}
            class="new-chat-dialog-input"
            type="text"
            placeholder={t('group_name_placeholder')}
            value={groupName()}
            onInput={(e) => setGroupName(e.currentTarget.value)}
          />
        </div>
      </div>

      {/* Error */}
      <Show when={error()}>
        <div class="new-chat-dialog-status new-chat-dialog-status-error">{error()}</div>
      </Show>

      {/* Selected contacts chips */}
      <Show when={selectedContacts().length > 0}>
        <div class="new-chat-dialog-chips">
          <For each={selectedContacts()} keyed={(c) => c.id}>
            {(c) => (
              <button
                class="new-chat-dialog-chip"
                onClick={() => toggleContact(c().id)}
              >
                {c().title}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </For>
        </div>
      </Show>

      {/* Section label */}
      <div class="new-chat-dialog-section-label">{t('select_contacts')}</div>

      <SearchField value={search()} onInput={setSearch} />

      <ContactList
        loading={loading()}
        contacts={filteredContacts()}
        selectedIds={selectedIds()}
        showCheckbox
        onPick={(contact) => toggleContact(contact.id)}
      />

      {/* Footer */}
      <div class="new-chat-dialog-footer">
        <button
          class="new-chat-dialog-btn new-chat-dialog-btn-secondary"
          onClick={() => props.onClose()}
        >
          {t('cancel')}
        </button>
        <button
          class="new-chat-dialog-btn new-chat-dialog-btn-primary"
          disabled={!groupName().trim() || creating()}
          onClick={() => void handleCreate()}
        >
          {creating() ? t('creating') : t('create')}
        </button>
      </div>
    </DialogShell>
  );
};

// =============================================================================
// Create Channel Dialog
// =============================================================================
const CreateChannelDialog = (props: CreateDialogProps) => {
  const [channelName, setChannelName] = createSignal('');
  const [description, setDescription] = createSignal('');
  const [creating, setCreating] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  useDialogChrome(() => props.onClose());

  const handleCreate = async () => {
    if (!channelName().trim() || creating()) return;
    setCreating(true);
    setError(null);
    try {
      const chatId = await invoke<number>('create_channel', {
        accountId: props.accountId,
        title: channelName().trim(),
        about: description().trim(),
        isMegagroup: false,
      });
      props.onCreated(chatId);
      props.onClose();
    } catch (err) {
      console.error('Failed to create channel:', err);
      setError(String(err));
      setCreating(false);
    }
  };

  return (
    <DialogShell title={t('create_channel_title')} onClose={() => props.onClose()}>
      {/* Form */}
      <div class="new-chat-dialog-body">
        <div class="new-chat-dialog-field">
          <label class="new-chat-dialog-label">{t('channel_name')}</label>
          <input
            ref={focusOnMount}
            class="new-chat-dialog-input"
            type="text"
            placeholder={t('channel_name_placeholder')}
            value={channelName()}
            onInput={(e) => setChannelName(e.currentTarget.value)}
          />
        </div>
        <div class="new-chat-dialog-field">
          <label class="new-chat-dialog-label">{t('channel_description')}</label>
          <textarea
            class="new-chat-dialog-textarea"
            placeholder={t('channel_description_placeholder')}
            value={description()}
            onInput={(e) => setDescription(e.currentTarget.value)}
          />
        </div>
      </div>

      {/* Error */}
      <Show when={error()}>
        <div class="new-chat-dialog-status new-chat-dialog-status-error">{error()}</div>
      </Show>

      {/* Footer */}
      <div class="new-chat-dialog-footer">
        <button
          class="new-chat-dialog-btn new-chat-dialog-btn-secondary"
          onClick={() => props.onClose()}
        >
          {t('cancel')}
        </button>
        <button
          class="new-chat-dialog-btn new-chat-dialog-btn-primary"
          disabled={!channelName().trim() || creating()}
          onClick={() => void handleCreate()}
        >
          {creating() ? t('creating') : t('create')}
        </button>
      </div>
    </DialogShell>
  );
};

// =============================================================================
// Secret Chat Dialog (shows not-supported notice + contact picker)
// =============================================================================
const SecretChatDialog = (props: CreateDialogProps) => {
  const [search, setSearch] = createSignal('');
  const { contacts, loading } = createContacts(() => props.accountId);
  useDialogChrome(() => props.onClose());
  const filteredContacts = createMemo(() => filterContacts(contacts(), search()));

  return (
    <DialogShell title={t('create_secret_chat_title')} onClose={() => props.onClose()}>
      {/* Notice about secret chats not being supported */}
      <div class="new-chat-dialog-notice">
        {t('secret_chat_not_supported')}
      </div>

      {/* Section label */}
      <div class="new-chat-dialog-section-label">{t('select_contact')}</div>

      <SearchField value={search()} onInput={setSearch} />

      {/* Contact list - disabled since secret chats not supported.
          When implemented: invoke('create_secret_chat', { accountId, userId: contact.id }) */}
      <ContactList
        loading={loading()}
        contacts={filteredContacts()}
        onPick={() => {}}
      />

      {/* Footer */}
      <div class="new-chat-dialog-footer">
        <button
          class="new-chat-dialog-btn new-chat-dialog-btn-secondary"
          onClick={() => props.onClose()}
        >
          {t('close')}
        </button>
      </div>
    </DialogShell>
  );
};

// =============================================================================
// Main NewChatButton
// =============================================================================
export const NewChatButton = (props: NewChatButtonProps) => {
  const [showMenu, setShowMenu] = createSignal(false);
  const [activeDialog, setActiveDialog] = createSignal<DialogType>(null);
  const [menuPos, setMenuPos] = createSignal<{ top: number; left: number } | null>(null);
  let menuRoot: HTMLDivElement | undefined;

  // Which networks publish posts: asked when an account appears and again when the menu opens, as a service can start later.
  const loadNetworks = (kinds: string) => { void usePostStore.getState().loadNetworks(kinds.split(' ').filter(isAutomationKind)); };
  createEffect(() => automationKinds().join(' '), (kinds) => { if (kinds) loadNetworks(kinds); });
  // Groups, channels and secret chats exist only in Telegram.
  const telegram = () => !providerOf(props.accountId);
  const canPost = createMemo(() => publishingAccounts().length > 0);

  // Anchor the menu under the button, kept inside the window (the sidebar can be narrow).
  const toggleMenu = () => {
    if (!showMenu()) {
      if (automationKinds().length > 0) loadNetworks(automationKinds().join(' '));
      const r = menuRoot?.getBoundingClientRect();
      if (r) {
        const width = 220;
        const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
        setMenuPos({ top: r.bottom + 4, left });
      }
    }
    setShowMenu((open) => !open);
  };

  // Close menu on outside click
  createEffect(showMenu, (open) => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRoot && !menuRoot.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setShowMenu(false); }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleEsc);
    };
  });

  const openDialog = (dialog: DialogType) => {
    setShowMenu(false);
    setActiveDialog(dialog);
  };

  const dialogProps = (accountId: string): CreateDialogProps => ({
    accountId,
    onClose: () => setActiveDialog(null),
    onCreated: (chatId: number) => props.onChatCreated?.(chatId),
  });

  return (
    <>
      <div style={{ 'position': 'relative' }} ref={(el) => { menuRoot = el; }} hidden={!telegram() && !canPost()}>
        <button
          class="icon-button"
          title={t('new_chat')}
          onClick={toggleMenu}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
        </button>
        <Show when={showMenu()}>
          <div class="new-chat-menu" style={menuPos() ? { 'top': `${menuPos()!.top}px`, 'left': `${menuPos()!.left}px`, 'right': 'auto' } : undefined}>
            <Show when={canPost()}>
              <button class="new-chat-menu-item" onClick={() => openDialog('post')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <path d="M12 8v8M8 12h8" />
                </svg>
                {t('new_post')}
              </button>
            </Show>
            <Show when={telegram()}>
              <button class="new-chat-menu-item" onClick={() => openDialog('group')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 00-3-3.87" />
                  <path d="M16 3.13a4 4 0 010 7.75" />
                </svg>
                {t('new_group')}
              </button>
              <button class="new-chat-menu-item" onClick={() => openDialog('secret')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </svg>
                {t('new_secret_chat')}
              </button>
              <button class="new-chat-menu-item" onClick={() => openDialog('channel')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 2L11 13" />
                  <path d="M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
                {t('new_channel')}
              </button>
            </Show>
          </div>
        </Show>
      </div>

      {/* Dialogs */}
      <Show when={activeDialog() === 'post'}>
        <NewPostDialog accountId={props.accountId} onClose={() => setActiveDialog(null)} />
      </Show>
      <Show when={props.accountId} keyed>
        {(accountId) => (
          <Switch>
            <Match when={activeDialog() === 'group'}>
              <CreateGroupDialog {...dialogProps(accountId)} />
            </Match>
            <Match when={activeDialog() === 'channel'}>
              <CreateChannelDialog {...dialogProps(accountId)} />
            </Match>
            <Match when={activeDialog() === 'secret'}>
              <SecretChatDialog {...dialogProps(accountId)} />
            </Match>
          </Switch>
        )}
      </Show>
    </>
  );
};
