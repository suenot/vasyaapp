import { createEffect, type Accessor } from 'solid-js';
import { subscribe } from '../transport';

/**
 * Subscribes to an engine event while the owner lives and `enabled` is true. The handler is
 * called with the latest closure, so it may read signals directly.
 */
export function useTauriEvent<T>(
  eventName: string,
  handler: (payload: T) => void,
  enabled: Accessor<boolean> = () => true,
) {
  createEffect(enabled, (on) => {
    if (!on) return;
    let unlisten: (() => void) | null = null;
    let live = true;
    subscribe<T>(eventName, (payload) => {
      if (live) handler(payload);
    }).then((fn) => {
      if (live) unlisten = fn;
      else fn();
    });
    return () => {
      live = false;
      unlisten?.();
    };
  });
}
