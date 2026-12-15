import { useCallback, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from '../../i18n';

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

/** Drag handle on the right edge of the chat list. Double click resets, arrow keys nudge. */
export const SidebarResizer = ({ width, onChange }: Props) => {
  const { t } = useTranslation();
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  const onPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startWidth: width };
    document.body.classList.add('sidebar-resizing');
  }, [width]);

  const onPointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onChange(clampSidebarWidth(drag.current.startWidth + e.clientX - drag.current.startX));
  }, [onChange]);

  const stop = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    document.body.classList.remove('sidebar-resizing');
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); onChange(clampSidebarWidth(width - KEY_STEP)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); onChange(clampSidebarWidth(width + KEY_STEP)); }
    else if (e.key === 'Home') { e.preventDefault(); onChange(SIDEBAR_DEFAULT_WIDTH); }
  };

  return (
    <div
      className="sidebar-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t('sidebar_resize')}
      aria-valuemin={SIDEBAR_MIN_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={() => onChange(SIDEBAR_DEFAULT_WIDTH)}
      onKeyDown={onKeyDown}
    />
  );
};
