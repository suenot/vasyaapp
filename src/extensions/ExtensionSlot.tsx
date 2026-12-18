import { createEffect, createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import { extensions } from './store';
import { mountSlot, type MountedSlot } from './loader';
import { sameContext } from './context';
import type { ExtensionContext, LoadedExtension, SlotName } from './types';

interface ExtensionSlotProps {
  name: SlotName;
  context: ExtensionContext;
}

/** Every loaded extension's slot of this name; renders nothing when none has one. */
export const ExtensionSlot = (props: ExtensionSlotProps) => {
  const hosts = createMemo(() => extensions().filter((ext) => ext.slots[props.name]));
  const context = createMemo(() => props.context, { equals: sameContext });
  return (
    <Show when={hosts().length > 0}>
      <div class={`ext-slot ext-slot-${props.name}`}>
        <For each={hosts()}>{(ext) => <SlotHost extension={ext} name={props.name} context={context()} />}</For>
      </div>
    </Show>
  );
};

interface SlotHostProps {
  extension: LoadedExtension;
  name: SlotName;
  context: ExtensionContext;
}

/** One extension's element: mounted once, updated on a chat change, destroyed with the component. */
const SlotHost = (props: SlotHostProps) => {
  const [node, setNode] = createSignal<HTMLDivElement>();
  let mounted: MountedSlot | undefined;
  createEffect(
    () => ({ el: node(), extension: props.extension, name: props.name, context: props.context }),
    ({ el, extension, name, context }) => {
      if (!el) return;
      if (mounted) mounted.update(context);
      else mounted = mountSlot(extension, name, el, context);
    },
  );
  onCleanup(() => mounted?.destroy());
  return <div class="ext-slot-item" data-extension={props.extension.name} ref={setNode} />;
};
