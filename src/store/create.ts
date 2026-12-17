// Small zustand-shaped store API on top of a Solid 2 store.
//
// Store modules keep the zustand form (`create<T>()(persist((set, get) => ({...}), opts))`), so
// actions and tests read and write state the same way as before. Two views of one state:
// - `useX.getState()` returns a plain object that is current right after `set` (Solid commits
//   store writes on the next microtask, zustand callers expect the new value at once);
// - `useX()` returns the reactive Solid store and `useX(selector)` a tracked accessor, so a
//   component re-runs only the bindings that read a changed key.
// `set` replaces top-level keys by reference; unchanged nested objects keep their identity, so
// `<For>` rows over them stay in place.
import { createStore } from 'solid-js';
import type { Store, StoreSetter } from 'solid-js';

export type SetState<T> = (partial: Partial<T> | ((state: T) => Partial<T>), replace?: boolean) => void;
export type GetState<T> = () => T;
type Listener<T> = (state: T, previous: T) => void;

export interface StoreApi<T> {
  getState: GetState<T>;
  setState: SetState<T>;
  subscribe: (listener: Listener<T>) => () => void;
}

export type StateCreator<T> = (set: SetState<T>, get: GetState<T>, api: StoreApi<T>) => T;

export interface UseStore<T> extends StoreApi<T> {
  /** The reactive store: read fields in JSX, memos or effect compute. */
  (): Store<T>;
  /** A tracked accessor over the reactive store. */
  <U>(selector: (state: Store<T>) => U): () => U;
}

const afterInit = new WeakMap<StoreApi<unknown>, (() => void)[]>();

export function create<T extends object>(): (creator: StateCreator<T>) => UseStore<T>;
export function create<T extends object>(creator: StateCreator<T>): UseStore<T>;
export function create<T extends object>(
  creator?: StateCreator<T>,
): UseStore<T> | ((creator: StateCreator<T>) => UseStore<T>) {
  return creator ? createStoreHook(creator) : createStoreHook;
}

function createStoreHook<T extends object>(creator: StateCreator<T>): UseStore<T> {
  let current = {} as T;
  const listeners = new Set<Listener<T>>();
  const [store, setStore] = createStore<Record<string, unknown>>({}) as unknown as [Store<T>, StoreSetter<T>];

  const setState: SetState<T> = (partial, replace) => {
    const patch = typeof partial === 'function' ? partial(current) : partial;
    if (!patch || patch === (current as Partial<T>)) return;
    const previous = current;
    const next = (replace ? { ...patch } : { ...current, ...patch }) as T;
    if (Object.keys(next).every((k) => next[k as keyof T] === previous[k as keyof T]) &&
        Object.keys(previous).every((k) => k in next)) return;
    current = next;
    setStore((draft) => {
      const d = draft as Record<string, unknown>;
      if (replace) for (const key of Object.keys(d)) if (!(key in next)) delete d[key];
      for (const key of Object.keys(patch)) d[key] = (next as Record<string, unknown>)[key];
    });
    for (const listener of listeners) listener(current, previous);
  };
  const getState: GetState<T> = () => current;
  const api: StoreApi<T> = {
    getState,
    setState,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  current = creator(setState, getState, api);
  setStore((draft) => {
    Object.assign(draft as object, current);
  });
  const pending = afterInit.get(api as StoreApi<unknown>);
  afterInit.delete(api as StoreApi<unknown>);
  pending?.forEach((run) => run());

  const use = ((selector?: (state: Store<T>) => unknown) =>
    selector ? () => selector(store) : store) as UseStore<T>;
  return Object.assign(use, api);
}

export interface PersistOptions<T, P = Partial<T>> {
  /** localStorage key; the stored JSON keeps zustand's `{ state, version }` shape. */
  name: string;
  version?: number;
  partialize?: (state: T) => P;
  migrate?: (persisted: unknown, version: number) => unknown;
  merge?: (persisted: unknown, current: T) => T;
  onRehydrateStorage?: (state: T) => ((state: T | undefined, error?: unknown) => void) | void;
}

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Saves the store to localStorage on every change and restores it once at creation. */
export function persist<T extends object, P = Partial<T>>(
  creator: StateCreator<T>,
  options: PersistOptions<T, P>,
): StateCreator<T> {
  return (set, get, api) => {
    const version = options.version ?? 0;
    const save = () => {
      const s = storage();
      if (!s) return;
      const state = get();
      const value = options.partialize ? options.partialize(state) : state;
      try {
        s.setItem(options.name, JSON.stringify({ state: value, version }));
      } catch {
        // Quota or private mode: the in-memory state still works.
      }
    };
    const persistedSet: SetState<T> = (partial, replace) => {
      set(partial, replace);
      save();
    };
    const persistedApi: StoreApi<T> = { ...api, setState: persistedSet };
    const initial = creator(persistedSet, get, persistedApi);
    api.setState = persistedSet;

    const done = options.onRehydrateStorage?.(initial) || undefined;
    let restored: T = initial;
    let error: unknown;
    try {
      const raw = storage()?.getItem(options.name);
      if (raw) {
        const parsed = JSON.parse(raw) as { state?: unknown; version?: number };
        let state = parsed.state;
        const from = parsed.version ?? 0;
        if (from !== version) state = options.migrate ? options.migrate(state, from) : undefined;
        if (state !== undefined) {
          restored = options.merge
            ? options.merge(state, initial)
            : ({ ...initial, ...(state as Partial<T>) } as T);
        }
      }
    } catch (e) {
      error = e;
    }
    if (done) {
      const list = afterInit.get(api as StoreApi<unknown>) ?? [];
      list.push(() => done(error ? undefined : get(), error));
      afterInit.set(api as StoreApi<unknown>, list);
    }
    return restored;
  };
}
