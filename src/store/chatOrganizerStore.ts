import { create } from './create';

// Local, per-device chat organisation (same pattern as muted chats and favorites):
// pinned chats float to the top, archived chats leave the main list.
const PINNED_KEY = 'pinnedChats';
const ARCHIVED_KEY = 'archivedChats';

function load(key: string): number[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is number => typeof v === 'number') : [];
  } catch { return []; }
}

interface ChatOrganizerState {
  pinned: number[];
  archived: Set<number>;
  showArchived: boolean;
  togglePin: (chatId: number) => void;
  toggleArchive: (chatId: number) => void;
  setShowArchived: (show: boolean) => void;
}

export const useChatOrganizerStore = create<ChatOrganizerState>((set) => ({
  pinned: load(PINNED_KEY),
  archived: new Set(load(ARCHIVED_KEY)),
  showArchived: false,
  togglePin: (chatId) => set((state) => {
    const pinned = state.pinned.includes(chatId) ? state.pinned.filter((id) => id !== chatId) : [...state.pinned, chatId];
    localStorage.setItem(PINNED_KEY, JSON.stringify(pinned));
    return { pinned };
  }),
  toggleArchive: (chatId) => set((state) => {
    const archived = new Set(state.archived);
    if (archived.has(chatId)) archived.delete(chatId); else archived.add(chatId);
    localStorage.setItem(ARCHIVED_KEY, JSON.stringify([...archived]));
    return { archived, showArchived: archived.size === 0 ? false : state.showArchived };
  }),
  setShowArchived: (showArchived) => set({ showArchived }),
}));
