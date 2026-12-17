import { createSignal, onCleanup } from 'solid-js';

/** Pointer movement before a press on a handle turns into a drag. */
const DRAG_THRESHOLD_PX = 5;

export interface PointerSortOptions {
  /** The element whose rows carry `data-sort-id`. */
  list: () => HTMLElement | undefined;
  /** Ids in their committed order. */
  ids: () => string[];
  /** Called once per finished drag or keyboard move with the new order. */
  commit: (ids: string[]) => void;
}

/**
 * Reorder a vertical list by dragging a handle. Press on a handle and move past 5 px: the
 * row follows the pointer, the other rows give way as it crosses their middle, and releasing
 * commits the new order. Escape-free: a pointercancel or an unmount drops the drag.
 */
export function createPointerSort(options: PointerSortOptions) {
  const [dragging, setDragging] = createSignal<string | null>(null);
  const [order, setOrder] = createSignal<string[] | null>(null);
  let stop: (() => void) | undefined;
  onCleanup(() => stop?.());

  const start = (id: string, e: PointerEvent) => {
    if (e.button !== 0 || stop) return;
    e.preventDefault();
    const startY = e.clientY;
    let current: string[] | null = null;

    const move = (ev: PointerEvent) => {
      if (!current) {
        if (Math.abs(ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
        current = options.ids();
        setDragging(id);
      }
      const rows = Array.from(options.list()?.querySelectorAll<HTMLElement>('[data-sort-id]') ?? [])
        .filter((row) => row.dataset.sortId !== id);
      let at = rows.findIndex((row) => {
        const box = row.getBoundingClientRect();
        return ev.clientY < box.top + box.height / 2;
      });
      if (at < 0) at = rows.length;
      const next = rows.map((row) => row.dataset.sortId as string);
      next.splice(at, 0, id);
      if (next.join('\n') !== current.join('\n')) {
        current = next;
        setOrder(next);
      }
    };
    const finish = (keep: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      stop = undefined;
      const final = current;
      setDragging(null);
      setOrder(null);
      if (keep && final && final.join('\n') !== options.ids().join('\n')) options.commit(final);
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    stop = cancel;
  };

  /** Keyboard move by one place; returns false at either end. */
  const nudge = (id: string, delta: -1 | 1): boolean => {
    const ids = options.ids();
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return false;
    const next = ids.slice();
    next.splice(from, 1);
    next.splice(to, 0, id);
    options.commit(next);
    return true;
  };

  /** Items in display order: the live order while a drag is on. */
  const arrange = <T,>(items: T[], idOf: (item: T) => string): T[] => {
    const live = order();
    if (!live) return items;
    const byId = new Map(items.map((item) => [idOf(item), item]));
    const shown: T[] = live.flatMap((id): T[] => {
      const item = byId.get(id);
      return item === undefined ? [] : [item];
    });
    // Rows added while dragging go to the end instead of vanishing.
    for (const item of items) if (!live.includes(idOf(item))) shown.push(item);
    return shown;
  };

  return { dragging, start, nudge, arrange };
}
