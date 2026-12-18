import { createEffect, createSignal, onCleanup, Show } from 'solid-js';
import { Portal } from '@solidjs/web';
import { t } from '../../i18n';
import { invoke, convertFileSrc } from '../../transport';
import './AvatarViewer.css';

interface AvatarViewerProps {
  chatId: number;
  chatTitle: string;
  accountId: string;
  initialPhotoSrc?: string;
  onClose: () => void;
}

export const AvatarViewer = (props: AvatarViewerProps) => {
  const [photos, setPhotos] = createSignal<string[]>([]);
  const [currentIndex, setCurrentIndex] = createSignal(0);
  const [loading, setLoading] = createSignal(true);
  const [closing, setClosing] = createSignal(false);
  const [scale, setScale] = createSignal(1);
  const [translate, setTranslate] = createSignal({ x: 0, y: 0 });
  const [dragging, setDragging] = createSignal(false);
  let dragStart = { x: 0, y: 0 };
  let translateStart = { x: 0, y: 0 };
  let content: HTMLDivElement | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  const handleClose = () => {
    if (closeTimer) return;
    setClosing(true);
    closeTimer = setTimeout(() => props.onClose(), 200);
  };

  // Fetch all profile photos for this chat
  createEffect(
    () => ({ accountId: props.accountId, chatId: props.chatId, initial: props.initialPhotoSrc }),
    ({ accountId, chatId, initial }) => {
      let cancelled = false;
      invoke<string[]>('get_user_photos', { accountId, chatId })
        .then((paths) => {
          if (cancelled) return;
          setPhotos(paths.map((p) => convertFileSrc(p)));
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          // If fetch fails but we have initialPhotoSrc, show just that
          if (initial) setPhotos([initial]);
          setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    },
  );

  const resetZoom = () => {
    setScale(1);
    setTranslate({ x: 0, y: 0 });
  };

  // Navigate photos
  const goToPrev = () => {
    setCurrentIndex((i) => (i > 0 ? i - 1 : i));
    resetZoom();
  };

  const goToNext = () => {
    const last = photos().length - 1;
    setCurrentIndex((i) => (i < last ? i + 1 : i));
    resetZoom();
  };

  // Keyboard navigation
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); handleClose(); }
    else if (e.key === 'ArrowLeft') goToPrev();
    else if (e.key === 'ArrowRight') goToNext();
  };
  window.addEventListener('keydown', onKey, true);

  // Lock body scroll
  document.body.style.overflow = 'hidden';
  onCleanup(() => {
    window.removeEventListener('keydown', onKey, true);
    if (closeTimer) clearTimeout(closeTimer);
    document.body.style.overflow = '';
  });

  // Zoom with mouse wheel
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
    if (scale() > 1) resetZoom();
    else setScale(2.5);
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

  // Determine current image src
  const currentSrc = () => (photos().length > 0 ? photos()[currentIndex()] : props.initialPhotoSrc || '');

  return (
    <Portal>
      <div class={`avatar-viewer-overlay${closing() ? ' avatar-viewer-closing' : ''}`}>
        {/* Title — top left */}
        <div class="avatar-viewer-title">{props.chatTitle}</div>

        {/* Counter — top center */}
        <Show when={photos().length > 1}>
          <div class="avatar-viewer-counter">
            {currentIndex() + 1} of {photos().length}
          </div>
        </Show>

        {/* Close button — top right */}
        <button class="avatar-viewer-close" onClick={handleClose} aria-label={t('close')}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Left arrow */}
        <Show when={photos().length > 1 && currentIndex() > 0}>
          <button class="avatar-viewer-nav left" onClick={goToPrev} aria-label={t('photo_prev')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        </Show>

        {/* Right arrow */}
        <Show when={photos().length > 1 && currentIndex() < photos().length - 1}>
          <button class="avatar-viewer-nav right" onClick={goToNext} aria-label={t('photo_next')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </Show>

        {/* Image */}
        <div ref={(el) => { content = el; }} class="avatar-viewer-content" onClick={handleContentClick}>
          <Show when={loading() && !props.initialPhotoSrc}>
            <div class="avatar-viewer-spinner" />
          </Show>
          <Show when={currentSrc()}>
            <img
              class="avatar-viewer-img"
              src={currentSrc()}
              alt={props.chatTitle}
              draggable="false"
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
          </Show>
        </div>
      </div>
    </Portal>
  );
};
