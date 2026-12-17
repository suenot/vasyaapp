/**
 * Ref callback that focuses an element once it is in the document.
 * The HTML autofocus attribute only fires for the first autofocus element a
 * document ever sees, so dialogs mounted later need this instead.
 */
export function focusOnMount(el: HTMLElement): void {
  requestAnimationFrame(() => {
    if (el.isConnected) el.focus();
  });
}
