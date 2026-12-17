import { createSignal, onCleanup, Show } from 'solid-js';
import { Portal } from '@solidjs/web';
import { t } from '../../i18n';
import { getCurrentWindow } from '@tauri-apps/api/window';
import './ImageViewer.css';

interface ImageViewerProps {
  src: string;
  alt?: string;
  caption?: string;
  senderName?: string;
  senderColor?: string;
  date?: string;
  onClose: () => void;
}

// Get sender initials
const getInitials = (name?: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name[0]?.toUpperCase() || '?';
};

export const ImageViewer = (props: ImageViewerProps) => {
  const [scale, setScale] = createSignal(1);
  const [translate, setTranslate] = createSignal({ x: 0, y: 0 });
  const [dragging, setDragging] = createSignal(false);
  const [closing, setClosing] = createSignal(false);
  let dragStart = { x: 0, y: 0 };
  let translateStart = { x: 0, y: 0 };
  let content: HTMLDivElement | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  const handleClose = () => {
    if (closeTimer) return;
    setClosing(true);
    closeTimer = setTimeout(() => props.onClose(), 200);
  };

  // Escape to close
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); handleClose(); }
  };
  window.addEventListener('keydown', onKey, true);

  // Fullscreen on open, restore on close (Tauri only — in a browser the
  // overlay itself is the viewer, there is no app window to toggle)
  document.body.style.overflow = 'hidden';
  let restoreWindow = () => {};
  if ('__TAURI_INTERNALS__' in window) {
    const win = getCurrentWindow();
    let wasFullscreen = true;
    let disposed = false;
    void win.isFullscreen().then((fs) => {
      wasFullscreen = fs;
      if (!fs && !disposed) void win.setFullscreen(true);
    });
    restoreWindow = () => {
      disposed = true;
      if (!wasFullscreen) void win.setFullscreen(false);
    };
  }

  onCleanup(() => {
    window.removeEventListener('keydown', onKey, true);
    if (closeTimer) clearTimeout(closeTimer);
    document.body.style.overflow = '';
    restoreWindow();
  });

  // Zoom with wheel
  const handleWheel = (e: WheelEvent) => {
    e.stopPropagation();
    const delta = e.deltaY > 0 ? -0.15 : 0.15;
    const next = Math.min(Math.max(scale() + delta, 0.5), 5);
    setScale(next);
    if (next <= 1) setTranslate({ x: 0, y: 0 });
  };

  // Double-click to toggle zoom
  const handleDoubleClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (scale() > 1) {
      setScale(1);
      setTranslate({ x: 0, y: 0 });
    } else {
      setScale(2.5);
    }
  };

  // Drag to pan when zoomed
  const handlePointerDown = (e: PointerEvent) => {
    if (scale() <= 1) return;
    e.stopPropagation();
    setDragging(true);
    dragStart = { x: e.clientX, y: e.clientY };
    translateStart = { ...translate() };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!dragging()) return;
    setTranslate({
      x: translateStart.x + e.clientX - dragStart.x,
      y: translateStart.y + e.clientY - dragStart.y,
    });
  };

  // Click content area (outside image) to close
  const handleContentClick = (e: MouseEvent) => {
    if (e.target === content) handleClose();
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = props.src;
    a.download = props.alt || 'image';
    a.click();
  };

  const zoomOut = () => {
    if (scale() <= 1.5) setTranslate({ x: 0, y: 0 });
    setScale(Math.max(scale() - 0.5, 0.5));
  };

  return (
    <Portal>
      <div class={`image-viewer-overlay${closing() ? ' image-viewer-closing' : ''}`}>
        {/* Top bar */}
        <div class="image-viewer-topbar">
          <div class="image-viewer-sender">
            <Show when={props.senderName}>
              <div
                class="image-viewer-sender-avatar"
                style={{ 'background-color': props.senderColor || '#65AADD' }}
              >
                {getInitials(props.senderName)}
              </div>
            </Show>
            <div class="image-viewer-sender-info">
              <Show when={props.senderName}><div class="image-viewer-sender-name">{props.senderName}</div></Show>
              <Show when={props.date}><div class="image-viewer-sender-date">{props.date}</div></Show>
            </div>
          </div>

          <button class="image-viewer-close" onClick={handleClose} aria-label={t('close')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Image */}
        <div
          ref={(el) => { content = el; }}
          class="image-viewer-content"
          onClick={handleContentClick}
        >
          <img
            class="image-viewer-img"
            src={props.src}
            alt={props.alt || 'Image'}
            draggable={false}
            style={{
              'transform': `translate(${translate().x}px, ${translate().y}px) scale(${scale()})`,
              'cursor': scale() > 1 ? (dragging() ? 'grabbing' : 'grab') : 'default',
            }}
            onWheel={handleWheel}
            onDblClick={handleDoubleClick}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDragging(false)}
          />
        </div>

        {/* Caption */}
        <Show when={props.caption}><div class="image-viewer-caption">{props.caption}</div></Show>

        {/* Bottom action bar */}
        <div class="image-viewer-bottombar">
          {/* Forward */}
          <button class="image-viewer-action" title={t('msg_forward')} onClick={handleClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 17 20 12 15 7" />
              <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
            </svg>
          </button>
          {/* Zoom in */}
          <button class="image-viewer-action" title={t('zoom_in')} onClick={() => setScale(Math.min(scale() + 0.5, 5))}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="11" y1="8" x2="11" y2="14" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </button>
          {/* Zoom out */}
          <button class="image-viewer-action" title={t('zoom_out')} onClick={zoomOut}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </button>
          {/* Download */}
          <button class="image-viewer-action" title={t('download')} onClick={handleDownload}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </button>
          {/* Delete */}
          <button class="image-viewer-action" title={t('msg_delete')} onClick={handleClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        </div>
      </div>
    </Portal>
  );
};
