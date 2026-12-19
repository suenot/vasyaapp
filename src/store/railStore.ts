import { create } from './create';
import { parseLayout, type RailLayout } from './railLayout';

const KEY = 'vasya-rail-layout';
const HINTS_KEY = 'vasya-rail-page-groups';

interface RailState {
  /** Order of accounts, agent pages and folders in the left rail; kept on this device. */
  layout: RailLayout;
  /** The group each agent page was last placed by (see placePages). */
  pageHints: Record<string, string>;
  setLayout: (layout: RailLayout) => void;
  setPlacement: (layout: RailLayout, pageHints: Record<string, string>) => void;
}

function load(): RailLayout {
  try {
    return parseLayout(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function loadHints(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(HINTS_KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch {
    return {};
  }
}

const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A storage that refuses writes still keeps the layout for this session.
  }
};

export const useRailStore = create<RailState>((set, get) => ({
  layout: load(),
  pageHints: loadHints(),
  setLayout: (layout) => {
    if (layout === get().layout) return;
    save(KEY, layout);
    set({ layout });
  },
  setPlacement: (layout, pageHints) => {
    if (layout !== get().layout) save(KEY, layout);
    if (pageHints !== get().pageHints) save(HINTS_KEY, pageHints);
    set({ layout, pageHints });
  },
}));
