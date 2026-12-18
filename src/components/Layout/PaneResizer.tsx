type DivPointerEvent = PointerEvent & { currentTarget: HTMLDivElement };

const KEY_STEP = 16;

/** A width kept between min and max. */
export const clampWidth = (width: number, min: number, max: number): number =>
  Math.round(Math.min(Math.max(min, max), Math.max(min, width)));

interface Props {
  /** class of the handle; the pane positions it */
  class: string;
  /** which edge of the pane the handle sits on, in reading order: 'end' widens to the right in LTR */
  edge: 'start' | 'end';
  width: number;
  defaultWidth: number;
  min: number;
  clamp: (width: number) => number;
  onChange: (width: number) => void;
  label: string;
  /** body class while dragging: keeps the resize cursor and stops text selection */
  bodyClass: string;
}

/**
 * Drag handle on one edge of a side pane (the chat list, the chat info).
 * Drag to resize, arrow keys nudge, Home or a double click resets. Mirrors itself in RTL.
 */
export const PaneResizer = (props: Props) => {
  let drag: { startX: number; startWidth: number; sign: number } | null = null;
  // Moving the pointer towards the edge widens the pane; in RTL the edges swap sides.
  const sign = () => {
    const rtl = document.documentElement.dir === 'rtl';
    return (props.edge === 'end' ? 1 : -1) * (rtl ? -1 : 1);
  };

  const onPointerDown = (e: DivPointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { startX: e.clientX, startWidth: props.width, sign: sign() };
    document.body.classList.add(props.bodyClass);
  };

  const onPointerMove = (e: DivPointerEvent) => {
    if (!drag) return;
    props.onChange(props.clamp(drag.startWidth + (e.clientX - drag.startX) * drag.sign));
  };

  const stop = (e: DivPointerEvent) => {
    if (!drag) return;
    drag = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    document.body.classList.remove(props.bodyClass);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const towardsRight = e.key === 'ArrowRight' ? 1 : -1;
      props.onChange(props.clamp(props.width + towardsRight * sign() * KEY_STEP));
    } else if (e.key === 'Home') {
      e.preventDefault();
      props.onChange(props.clamp(props.defaultWidth));
    }
  };

  return (
    <div
      class={props.class}
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      aria-valuemin={props.min}
      aria-valuenow={props.width}
      tabindex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDblClick={() => props.onChange(props.clamp(props.defaultWidth))}
      onKeyDown={onKeyDown}
    />
  );
};
