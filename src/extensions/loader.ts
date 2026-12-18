// Loads the owner's optional extensions and mounts their slots. No Solid here: the app wires it
// in store.ts and ExtensionSlot.tsx, the tests drive it with fake fetch and import functions.
import { SLOT_NAMES, type ExtensionContext, type LoadedExtension, type ManifestEntry, type Slot, type SlotName, type Titles } from './types';

export const MANIFEST_URL = '/extensions/index.json';

export type FetchFn = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
export type ImportFn = (entry: string) => Promise<unknown>;
export type WarnFn = (...args: unknown[]) => void;

const defaultFetch: FetchFn = (url) => fetch(url, { cache: 'no-cache' });
const defaultImport: ImportFn = (entry) => import(/* @vite-ignore */ entry);
export const defaultWarn: WarnFn = (...args) => console.warn(...args);

/** Same-origin absolute paths only: an extension is the owner's own file, never another site's script. */
const isSameOriginPath = (entry: string) => entry.startsWith('/') && !entry.startsWith('//') && !entry.startsWith('/\\');

/** The manifest's valid entries. A missing file, bad JSON or a network error means none, silently. */
export async function readManifest(fetchFn: FetchFn = defaultFetch, url: string = MANIFEST_URL, warn: WarnFn = defaultWarn): Promise<ManifestEntry[]> {
  let data: unknown;
  try {
    const res = await fetchFn(url);
    if (!res.ok) return [];
    data = await res.json();
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const entries: ManifestEntry[] = [];
  for (const item of data) {
    const name = (item as { name?: unknown } | null)?.name;
    const entry = (item as { entry?: unknown } | null)?.entry;
    if (typeof name !== 'string' || typeof entry !== 'string' || !isSameOriginPath(entry)) {
      warn('[extensions] skipped a manifest entry: needs a name and a same-origin entry path', item);
      continue;
    }
    entries.push({ name, entry });
  }
  return entries;
}

/** The slots of a module's default export that have a mount function. */
function slotsOf(mod: unknown): Partial<Record<SlotName, Slot>> {
  const ext = (mod as { default?: unknown } | null)?.default as { slots?: Record<string, unknown> } | undefined;
  const slots: Partial<Record<SlotName, Slot>> = {};
  if (!ext || typeof ext !== 'object' || !ext.slots || typeof ext.slots !== 'object') return slots;
  for (const name of SLOT_NAMES) {
    const slot = ext.slots[name] as Slot | undefined;
    if (slot && typeof slot.mount === 'function') slots[name] = slot;
  }
  return slots;
}

/** The module's titles object when it has a resolve function. */
function titlesOf(mod: unknown): Titles | undefined {
  const titles = ((mod as { default?: unknown } | null)?.default as { titles?: unknown } | undefined)?.titles as Titles | undefined;
  return titles && typeof titles === 'object' && typeof titles.resolve === 'function' ? titles : undefined;
}

export interface LoadOptions {
  fetchFn?: FetchFn;
  importFn?: ImportFn;
  url?: string;
  warn?: WarnFn;
}

/** Every extension that loads, in manifest order. One that fails is logged and skipped. */
export async function loadExtensions(options: LoadOptions = {}): Promise<LoadedExtension[]> {
  const { fetchFn = defaultFetch, importFn = defaultImport, url = MANIFEST_URL, warn = defaultWarn } = options;
  const entries = await readManifest(fetchFn, url, warn);
  const loaded = await Promise.all(entries.map(async ({ name, entry }): Promise<LoadedExtension | null> => {
    try {
      const mod = await importFn(entry);
      const declared = (mod as { default?: { name?: unknown } } | null)?.default?.name;
      const slots = slotsOf(mod);
      const titles = titlesOf(mod);
      if (Object.keys(slots).length === 0 && !titles) {
        warn(`[extensions] ${name}: no usable slots or titles, skipped`);
        return null;
      }
      const loaded: LoadedExtension = { name: typeof declared === 'string' && declared ? declared : name, slots };
      if (titles) loaded.titles = titles;
      return loaded;
    } catch (error) {
      warn(`[extensions] ${name} failed to load`, error);
      return null;
    }
  }));
  return loaded.filter((ext): ext is LoadedExtension => ext !== null);
}

/** A mounted slot: the client calls update on a chat change and destroy when the slot leaves the screen. */
export interface MountedSlot {
  update(ctx: ExtensionContext): void;
  destroy(): void;
}

/** Mounts one extension's slot into el. Whatever the extension throws is logged, never rethrown. */
export function mountSlot(ext: LoadedExtension, name: SlotName, el: HTMLElement, ctx: ExtensionContext, warn: WarnFn = defaultWarn): MountedSlot {
  const slot = ext.slots[name];
  let update: ((ctx: ExtensionContext) => void) | undefined;
  let destroy: (() => void) | undefined;
  let alive = true;
  const guard = (what: string, run: () => void) => {
    try {
      run();
    } catch (error) {
      warn(`[extensions] ${ext.name} ${name} ${what} failed`, error);
    }
  };
  guard('mount', () => {
    const result = slot?.mount(el, ctx);
    if (typeof result === 'function') destroy = result;
    else if (result && typeof result === 'object') {
      if (typeof result.update === 'function') update = (next) => result.update!(next);
      if (typeof result.destroy === 'function') destroy = () => result.destroy!();
    }
  });
  return {
    update(next) {
      if (alive && update) guard('update', () => update!(next));
    },
    destroy() {
      if (!alive) return;
      alive = false;
      if (destroy) guard('destroy', destroy);
    },
  };
}
