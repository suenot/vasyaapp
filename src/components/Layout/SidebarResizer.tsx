import { t } from '../../i18n';
import { PaneResizer, clampWidth } from './PaneResizer';

export const SIDEBAR_DEFAULT_WIDTH = 320;
export const SIDEBAR_MIN_WIDTH = 260;
const SIDEBAR_MAX_WIDTH = 640;
/** The narrowest the open chat may get. */
export const CHAT_MIN_WIDTH = 360;
/** Width of the icon rail left of the chat list (MainLayout.css .app-rail). */
export const RAIL_WIDTH = 72;

/** Largest sidebar that still leaves room for the open chat. */
export const clampSidebarWidth = (width: number): number =>
  clampWidth(width, SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, window.innerWidth - RAIL_WIDTH - CHAT_MIN_WIDTH));

interface Props {
  width: number;
  onChange: (width: number) => void;
}

/** Drag handle on the right edge of the chat list. Double click resets, arrow keys nudge. */
export const SidebarResizer = (props: Props) => (
  <PaneResizer
    class="sidebar-resizer"
    edge="end"
    width={props.width}
    defaultWidth={SIDEBAR_DEFAULT_WIDTH}
    min={SIDEBAR_MIN_WIDTH}
    clamp={clampSidebarWidth}
    onChange={props.onChange}
    label={t('sidebar_resize')}
    bodyClass="sidebar-resizing"
  />
);
