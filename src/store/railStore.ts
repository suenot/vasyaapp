import { create } from './create';
import { parseLayout, type RailLayout } from './railLayout';

const KEY = 'vasya-rail-layout';
const HINTS_KEY = 'vasya-rail-page-groups';

interface RailState {
  /** Order of accounts, agent pages and folders in the left rail. The server keeps it (see railSync); this browser holds a copy to start with. */
  layout: RailLayout;
  /** The group each agent page was last placed by (see placePages). */
  pageHints: Record<string, string>;
  /** False until the server's rail is here: agent pages are not placed into folders before that. */
  ready: boolean;
  /** A change the user made. */
  setLayout: (layout: RailLayout) => void;
  /** Agent pages put into folders by the app. */
  setPlacement: (layout: RailLayout, pageHints: Record<string, string>) => void;
  /** The server's rail; not reported as a change. */
  applyServer: (layout: RailLayout, pageHints: Record<string, string>) => void;
  setReady: (ready: boolean) => void;
  /** Who hears about changes made here; `auto` for setPlacement. */
  setOnChange: (listener: ((auto: boolean) => void) | null) => void;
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

let onChange: ((auto: boolean) => void) | null = null;

export const useRailStore = create<RailState>((set, get) => ({
  layout: load(),
  pageHints: loadHints(),
  ready: true,
  setLayout: (layout) => {
    if (layout === get().layout) return;
    save(KEY, layout);
    set({ layout });
    onChange?.(false);
  },
  setPlacement: (layout, pageHints) => {
    if (layout !== get().layout) save(KEY, layout);
    if (pageHints !== get().pageHints) save(HINTS_KEY, pageHints);
    set({ layout, pageHints });
    onChange?.(true);
  },
  applyServer: (layout, pageHints) => {
    const now = get();
    // The same content keeps its identity, so the rail does not redraw.
    if (JSON.stringify([now.layout, now.pageHints]) === JSON.stringify([layout, pageHints])) return;
    save(KEY, layout);
    save(HINTS_KEY, pageHints);
    set({ layout, pageHints });
  },
  setReady: (ready) => set({ ready }),
  setOnChange: (listener) => {
    onChange = listener;
  },
}));
