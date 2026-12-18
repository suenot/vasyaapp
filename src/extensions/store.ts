import { createSignal } from 'solid-js';
import { loadExtensions, type LoadOptions } from './loader';
import { cachedChatContext } from './context';
import { resolveChatLabel, watchTitles } from './titles';
import type { ChatLabel, LoadedExtension } from './types';

const [extensions, setExtensions] = createSignal<LoadedExtension[]>([]);
/** The extensions that name chats; empty in the usual case, so labels cost one signal read. */
const [titleSources, setTitleSources] = createSignal<LoadedExtension[]>([]);
/** Bumped when an extension reports new title data: every label re-resolves. */
const [labelVersion, setLabelVersion] = createSignal(0);

/** The extensions that loaded; empty until (and unless) the manifest names some. */
export { extensions };

let started: Promise<void> | null = null;

/** Loads the extensions once, in the background. Never rejects. */
export function startExtensions(options?: LoadOptions): Promise<void> {
  started ??= loadExtensions(options)
    .then((list) => {
      if (list.length === 0) return;
      setExtensions(list);
      const naming = list.filter((ext) => ext.titles);
      if (naming.length === 0) return;
      setTitleSources(naming);
      watchTitles(naming, () => setLabelVersion((v) => v + 1), options?.warn);
    })
    .catch((error) => console.warn('[extensions] loading failed', error));
  return started;
}

/**
 * How an extension names this chat, or null to show the chat's own title. Reactive: read it in JSX
 * or a memo and it follows the extensions' data. Groups and channels are never passed to extensions.
 */
export function chatLabel(accountId: string | undefined, chat: { id: number; title: string; chatType?: string }): ChatLabel | null {
  const sources = titleSources();
  if (sources.length === 0 || !accountId || chat.chatType !== 'user') return null;
  labelVersion();
  return resolveChatLabel(sources, cachedChatContext(accountId, chat));
}
