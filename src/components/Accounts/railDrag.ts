import { createSignal, onCleanup } from 'solid-js';
import { railKey, type RailDrop, type RailItem } from '../../store/railLayout';

/** Mouse movement before a press turns into a drag. */
const MOUSE_THRESHOLD_PX = 5;
/** On a touch screen a drag starts after a still press; moving earlier scrolls the rail. */
const TOUCH_HOLD_MS = 350;
const TOUCH_SLOP_PX = 8;
/** A closed folder held under a dragged account opens, as on a phone home screen. */
const SPRING_OPEN_MS = 600;
/** Rail edge band that scrolls it while dragging. */
const SCROLL_EDGE_PX = 36;
/** Half the gap between rail items: where the insertion line sits. */
const HALF_GAP_PX = 4;
const LINE_WIDTH_PX = 40;
const EASE = 'cubic-bezier(0.2, 0.9, 0.25, 1)';

export interface RailLine { x: number; y: number; width: number }

export interface RailDropView {
  drop: RailDrop;
  /** Insertion line, viewport coordinates. */
  line?: RailLine;
  /** Key of the account or folder that takes the drop (a new folder, or into a folder). */
  target?: string;
}

export interface RailDragState {
  key: string;
  view: RailDropView | null;
}

export interface RailDragOptions {
  /** The rail list: top-level items are its children with `data-rail-key`. */
  list: () => HTMLElement | undefined;
  /** A finished drag; `from` is where the dragged item was last seen, for the settle animation. */
  drop: (item: RailItem, drop: RailDrop, from: DOMRect) => void;
  /** A closed folder held under a dragged account. */
  open: (folderId: string) => void;
  /** A touch press held still and released: the context menu. */
  menu: (item: RailItem, x: number, y: number) => void;
}

const itemOf = (key: string): RailItem => ({ kind: key.startsWith('a:') ? 'account' : 'folder', id: key.slice(2) });
const lineAt = (box: DOMRect, y: number): RailLine => ({ x: box.left + box.width / 2, y, width: Math.min(LINE_WIDTH_PX, box.width) });

/** Where a drag at (x, y) would land. Exported for the probe scripts; pure DOM reads. */
export function findDrop(list: HTMLElement, item: RailItem, x: number, y: number): RailDropView | null {
  const box = list.getBoundingClientRect();
  if (x < box.left - 56 || x > box.right + 56) return null;
  const key = railKey(item);
  const tops = Array.from(list.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && !!el.dataset.railKey && el.dataset.railKey !== key,
  );
  if (tops.length === 0) return null;
  const lastTop = tops[tops.length - 1].getBoundingClientRect();
  const end = (): RailDropView => ({ drop: { at: 'end' }, line: lineAt(lastTop, lastTop.bottom + HALF_GAP_PX) });

  if (item.kind === 'folder') {
    for (const el of tops) {
      const r = el.getBoundingClientRect();
      if (y < r.top + r.height / 2) return { drop: { at: 'before', item: itemOf(el.dataset.railKey!) }, line: lineAt(r, r.top - HALF_GAP_PX) };
    }
    return end();
  }

  if (y > lastTop.bottom + HALF_GAP_PX) return end();
  const candidates = Array.from(list.querySelectorAll<HTMLElement>('[data-rail-key^="a:"], [data-rail-head]'))
    .filter((el) => el.dataset.railKey !== key && !el.closest('[inert]'));
  let best: HTMLElement | undefined;
  let bestBox: DOMRect | undefined;
  let bestDistance = Infinity;
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const distance = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (distance < bestDistance) [best, bestBox, bestDistance] = [el, r, distance];
  }
  if (!best || !bestBox) return end();
  const r = bestBox;
  const rel = (y - r.top) / r.height;

  const folderId = best.dataset.railHead;
  if (folderId) {
    const root = best.closest<HTMLElement>('[data-rail-key]') ?? best;
    const rootBox = root.getBoundingClientRect();
    const folder: RailItem = { kind: 'folder', id: folderId };
    const open = root.classList.contains('open');
    if (rel < (open ? 0.35 : 0.28)) return { drop: { at: 'before', item: folder }, line: lineAt(r, rootBox.top - HALF_GAP_PX) };
    if (!open && rel > 0.72) {
      return root === tops[tops.length - 1] ? end() : { drop: { at: 'after', item: folder }, line: lineAt(r, rootBox.bottom + HALF_GAP_PX) };
    }
    if (open) {
      const first = Array.from(root.querySelectorAll<HTMLElement>('.rail-folder-list > [data-rail-key]')).find((el) => el.dataset.railKey !== key);
      if (first) {
        const fr = first.getBoundingClientRect();
        return { drop: { at: 'before', item: itemOf(first.dataset.railKey!) }, line: lineAt(fr, fr.top - HALF_GAP_PX) };
      }
    }
    return { drop: { at: 'into', folder: folderId }, target: 'f:' + folderId };
  }

  const target = itemOf(best.dataset.railKey!);
  const before: RailDropView = { drop: { at: 'before', item: target }, line: lineAt(r, r.top - HALF_GAP_PX) };
  const after: RailDropView = { drop: { at: 'after', item: target }, line: lineAt(r, r.bottom + HALF_GAP_PX) };
  // Inside a folder only the order changes; a loose account dropped on in the middle makes a folder.
  if (best.dataset.folder) return rel < 0.5 ? before : after;
  if (rel < 0.28) return before;
  if (rel > 0.72) return after;
  return { drop: { at: 'merge', account: target.id }, target: best.dataset.railKey };
}

/**
 * Animates rail items from where they were to where a change puts them (FLIP). Items keep their
 * DOM nodes across the change (keyed lists), so each one is measured before and after; a child
 * that moves with its folder only plays its own part of the move. `from` overrides the start of
 * one item: the dragged one starts where the ghost was dropped.
 */
export function flip(list: HTMLElement | undefined, change: () => void, from?: { key: string; rect: DOMRect }) {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!list || reduce) {
    change();
    return;
  }
  const visible = (el: HTMLElement) => !el.closest('[inert]');
  const before = new Map<string, DOMRect>();
  for (const el of list.querySelectorAll<HTMLElement>('[data-flip]')) if (visible(el)) before.set(el.dataset.flip!, el.getBoundingClientRect());
  if (from) before.set(from.key, from.rect);
  change();
  requestAnimationFrame(() => {
    const moves = new Map<HTMLElement, { dx: number; dy: number }>();
    for (const el of list.querySelectorAll<HTMLElement>('[data-flip]')) {
      if (!visible(el)) continue;
      const a = before.get(el.dataset.flip!);
      if (!a) {
        el.animate([{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE });
        continue;
      }
      const b = el.getBoundingClientRect();
      moves.set(el, { dx: a.left - b.left, dy: a.top - b.top });
    }
    for (const [el, move] of moves) {
      const parent = el.parentElement?.closest<HTMLElement>('[data-flip]');
      const carried = parent ? moves.get(parent) : undefined;
      const dx = move.dx - (carried?.dx ?? 0);
      const dy = move.dy - (carried?.dy ?? 0);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 300, easing: EASE });
    }
  });
}

/** A short bump on an element that took a drop. */
export function bump(el: Element | null | undefined) {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!el || reduce) return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 320, easing: EASE });
}

/**
 * Drag and drop for the rail. Press an account or a folder and move (on touch: hold still first):
 * a lifted copy follows the pointer, a line shows where it goes, and an account or folder under the
 * pointer lights up when the drop would make a folder or add to one. Escape or a cancelled pointer
 * drops nothing; a click right after a drag is swallowed.
 */
export function createRailDrag(options: RailDragOptions) {
  const [state, setState] = createSignal<RailDragState | null>(null);
  let stop: ((commit: boolean) => void) | undefined;
  let touchPress = false;
  onCleanup(() => stop?.(false));

  const swallowClick = () => {
    const swallow = (ev: Event) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
  };

  const press = (e: PointerEvent, item: RailItem) => {
    if (e.button !== 0 || stop) return;
    const handle = e.currentTarget as HTMLElement;
    const moving = item.kind === 'folder' ? handle.closest<HTMLElement>('[data-rail-key]') ?? handle : handle;
    const touch = e.pointerType === 'touch';
    const start = { x: e.clientX, y: e.clientY };
    let last = start;
    let ghost: HTMLElement | null = null;
    let size = { w: 0, h: 0 };
    let offset = { x: 0, y: 0 };
    let view: RailDropView | null = null;
    let moved = false;
    let spring: { folder: string; timer: number } | null = null;
    let hold = 0;
    touchPress = touch;

    const place = (x: number, y: number) => {
      // translate, not transform: the lifted look scales the ghost with `scale`, about its centre.
      if (ghost) ghost.style.translate = `${x - offset.x}px ${y - offset.y}px`;
    };
    const begin = () => {
      const r = moving.getBoundingClientRect();
      size = { w: r.width, h: r.height };
      offset = { x: start.x - r.left, y: start.y - r.top };
      ghost = moving.cloneNode(true) as HTMLElement;
      for (const node of [ghost, ...ghost.querySelectorAll<HTMLElement>('*')]) {
        for (const attr of ['data-rail-key', 'data-rail-head', 'data-flip', 'id']) node.removeAttribute(attr);
      }
      ghost.classList.add('rail-drag-ghost');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = r.width + 'px';
      ghost.style.height = r.height + 'px';
      (moving.closest('.main-layout') ?? document.body).appendChild(ghost);
      place(last.x, last.y);
      document.documentElement.classList.add('rail-dragging');
      setState({ key: railKey(item), view: null });
      if (touch) navigator.vibrate?.(8);
    };
    const scroll = (y: number) => {
      const rail = options.list()?.closest<HTMLElement>('.app-rail');
      if (!rail) return;
      const r = rail.getBoundingClientRect();
      if (y < r.top + SCROLL_EDGE_PX) rail.scrollTop -= 10;
      else if (y > r.bottom - SCROLL_EDGE_PX) rail.scrollTop += 10;
    };
    const springAt = (next: RailDropView | null) => {
      const folder = next?.drop.at === 'into' ? next.drop.folder : null;
      if (spring?.folder === folder) return;
      if (spring) clearTimeout(spring.timer);
      spring = folder
        ? { folder, timer: window.setTimeout(() => { spring = null; options.open(folder); }, SPRING_OPEN_MS) }
        : null;
    };

    const move = (ev: PointerEvent) => {
      last = { x: ev.clientX, y: ev.clientY };
      const distance = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
      if (!ghost) {
        if (touch) {
          if (distance > TOUCH_SLOP_PX) finish(false);
          return;
        }
        if (distance < MOUSE_THRESHOLD_PX) return;
        begin();
      }
      if (distance > TOUCH_SLOP_PX) moved = true;
      place(ev.clientX, ev.clientY);
      scroll(ev.clientY);
      const list = options.list();
      view = list ? findDrop(list, item, ev.clientX, ev.clientY) : null;
      springAt(view);
      setState({ key: railKey(item), view });
    };
    const finish = (commit: boolean) => {
      clearTimeout(hold);
      if (spring) clearTimeout(spring.timer);
      spring = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('touchmove', block);
      window.removeEventListener('dragstart', noNative, true);
      stop = undefined;
      touchPress = false;
      if (!ghost) return;
      const r = ghost.getBoundingClientRect();
      // The ghost is drawn lifted (scaled about its centre): the item's own box sits inside it.
      const from = new DOMRect(r.left + (r.width - size.w) / 2, r.top + (r.height - size.h) / 2, size.w, size.h);
      ghost.remove();
      ghost = null;
      document.documentElement.classList.remove('rail-dragging');
      setState(null);
      swallowClick();
      if (touch && !moved && commit) options.menu(item, last.x, last.y);
      else if (commit && view) options.drop(item, view.drop, from);
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      finish(false);
    };
    const block = (ev: TouchEvent) => {
      if (ghost && ev.cancelable) ev.preventDefault();
    };
    // The browser's own drag of an avatar picture would cancel the pointer stream.
    const noNative = (ev: DragEvent) => ev.preventDefault();

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('dragstart', noNative, true);
    if (touch) {
      window.addEventListener('touchmove', block, { passive: false });
      hold = window.setTimeout(begin, TOUCH_HOLD_MS);
    }
    stop = finish;
  };

  return {
    state,
    press,
    /** A touch press is on: the browser's own long-press menu must not open over it. */
    busy: () => touchPress,
  };
}
