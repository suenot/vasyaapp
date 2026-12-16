import { createEffect, createSignal, onSettled, untrack } from 'solid-js';
import {
  Virtualizer,
  elementScroll,
  observeElementOffset,
  observeElementRect,
  type VirtualItem,
  type VirtualizerOptions,
} from '@tanstack/virtual-core';

/** The options a caller sets; the element observers and scroll function are filled in. */
export type VirtualListOptions<TScroll extends Element, TItem extends Element> = Omit<
  VirtualizerOptions<TScroll, TItem>,
  'observeElementRect' | 'observeElementOffset' | 'scrollToFn' | 'onChange'
>;

export interface VirtualList<TItem extends Element> {
  /** The rows to render now (signal, updates on scroll and resize). */
  items: () => VirtualItem[];
  /** Full height of the list in px. */
  totalSize: () => number;
  scrollToIndex: Virtualizer<Element, TItem>['scrollToIndex'];
  /**
   * Ref callback for a row (the row needs `data-index`). Measurement waits for
   * a microtask: Solid runs refs before the node is attached, and the
   * virtualizer writes signals while it measures.
   */
  measureElement: (el: TItem) => void;
  instance: Virtualizer<Element, TItem>;
}

/**
 * Solid 2 adapter over @tanstack/virtual-core (replaces @tanstack/react-virtual).
 * `options` is read in a tracking scope: change `count` or `estimateSize` there
 * and the virtualizer re-measures.
 */
export function createVirtualList<TScroll extends Element, TItem extends Element>(
  options: () => VirtualListOptions<TScroll, TItem>,
): VirtualList<TItem> {
  const [items, setItems] = createSignal<VirtualItem[]>([]);
  const [totalSize, setTotalSize] = createSignal(0);

  const publish = (v: Virtualizer<TScroll, TItem>) => {
    setItems(v.getVirtualItems());
    setTotalSize(v.getTotalSize());
  };
  const resolve = (opts: VirtualListOptions<TScroll, TItem>): VirtualizerOptions<TScroll, TItem> => ({
    observeElementRect,
    observeElementOffset,
    scrollToFn: elementScroll,
    ...opts,
    onChange: (v) => publish(v),
  });

  const instance = new Virtualizer<TScroll, TItem>(resolve(untrack(options)));

  createEffect(options, (opts) => {
    instance.setOptions(resolve(opts));
    instance._willUpdate();
    instance.measure();
    publish(instance);
  });

  onSettled(() => {
    const cleanup = instance._didMount();
    instance._willUpdate();
    publish(instance);
    return cleanup;
  });

  return {
    items,
    totalSize,
    scrollToIndex: (index, opts) => instance.scrollToIndex(index, opts),
    measureElement: (el) => {
      queueMicrotask(() => {
        if (el.isConnected) instance.measureElement(el);
      });
    },
    instance: instance as unknown as Virtualizer<Element, TItem>,
  };
}
