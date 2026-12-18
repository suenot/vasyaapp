import { create } from './create';
import { parseLayout, type RailLayout } from './railLayout';

const KEY = 'vasya-rail-layout';

interface RailState {
  /** Order of accounts and folders in the left rail; kept on this device. */
  layout: RailLayout;
  setLayout: (layout: RailLayout) => void;
}

function load(): RailLayout {
  try {
    return parseLayout(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export const useRailStore = create<RailState>((set, get) => ({
  layout: load(),
  setLayout: (layout) => {
    if (layout === get().layout) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(layout));
    } catch {
      // A storage that refuses writes still keeps the layout for this session.
    }
    set({ layout });
  },
}));
