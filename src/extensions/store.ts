import { createSignal } from 'solid-js';
import { loadExtensions, type LoadOptions } from './loader';
import type { LoadedExtension } from './types';

const [extensions, setExtensions] = createSignal<LoadedExtension[]>([]);

/** The extensions that loaded; empty until (and unless) the manifest names some. */
export { extensions };

let started: Promise<void> | null = null;

/** Loads the extensions once, in the background. Never rejects. */
export function startExtensions(options?: LoadOptions): Promise<void> {
  started ??= loadExtensions(options)
    .then((list) => {
      if (list.length > 0) setExtensions(list);
    })
    .catch((error) => console.warn('[extensions] loading failed', error));
  return started;
}
