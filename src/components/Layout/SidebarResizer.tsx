import { t } from '../../i18n';

export const SIDEBAR_DEFAULT_WIDTH = 320;
export const SIDEBAR_MIN_WIDTH = 260;
const SIDEBAR_MAX_WIDTH = 640;
const CHAT_MIN_WIDTH = 360;
const KEY_STEP = 16;

/** Largest sidebar that still leaves room for the open chat. */
export const clampSidebarWidth = (width: number): number => {
  const max = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, window.innerWidth - CHAT_MIN_WIDTH));
  return Math.round(Math.min(max, Math.max(SIDEBAR_MIN_WIDTH, width)));
};

interface Props {
  width: number;
  onChange: (width: number) => void;
}

type DivPointerEvent = PointerEvent & { currentTarget: HTMLDivElement };

/** Drag handle on the right edge of the chat list. Double click resets, arrow keys nudge. */
export const SidebarResizer = (props: Props) => {
  let drag: { startX: number; startWidth: number } | null = null;

  const onPointerDown = (e: DivPointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { startX: e.clientX, startWidth: props.width };
    document.body.classList.add('sidebar-resizing');
  };

  const onPointerMove = (e: DivPointerEvent) => {
    if (!drag) return;
    props.onChange(clampSidebarWidth(drag.startWidth + e.clientX - drag.startX));
  };

  const stop = (e: DivPointerEvent) => {
    if (!drag) return;
    drag = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    document.body.classList.remove('sidebar-resizing');
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); props.onChange(clampSidebarWidth(props.width - KEY_STEP)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); props.onChange(clampSidebarWidth(props.width + KEY_STEP)); }
    else if (e.key === 'Home') { e.preventDefault(); props.onChange(SIDEBAR_DEFAULT_WIDTH); }
  };

  return (
    <div
      class="sidebar-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t('sidebar_resize')}
      aria-valuemin={SIDEBAR_MIN_WIDTH}
      aria-valuenow={props.width}
      tabindex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDblClick={() => props.onChange(SIDEBAR_DEFAULT_WIDTH)}
      onKeyDown={onKeyDown}
    />
  );
};
