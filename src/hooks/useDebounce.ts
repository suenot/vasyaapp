import { createEffect, createSignal, untrack, type Accessor } from 'solid-js';

/** The value of `value` once it has not changed for `delay` ms. */
export function useDebounce<T>(value: Accessor<T>, delay: number): Accessor<T> {
  const [debounced, setDebounced] = createSignal<T>(untrack(value) as Exclude<T, Function>);
  createEffect(value, (next) => {
    const timer = setTimeout(() => setDebounced(() => next), delay);
    return () => clearTimeout(timer);
  });
  return debounced;
}
