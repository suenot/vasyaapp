import { createEffect, createSignal, Match, Show, Switch } from 'solid-js';
import { Skeleton } from '../common/Skeleton';
import { convertFileSrc } from '../../transport';
import { useMediaQueue, cancelQueuedDownload } from '../../hooks/useMediaQueue';
import { automationNetworkOf } from '../../transport/providerRegistry';
import type { MediaInfo } from '../../types/telegram';
import { VoiceMessage } from './VoiceMessage';
import { ImageViewer } from './ImageViewer';
import { t } from '../../i18n';
import './MediaAttachment.css';

interface MediaAttachmentProps {
  media: MediaInfo;
  accountId: string;
  chatId: number;
  messageId: number;
  messageText?: string;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Types that auto-download when visible
const AUTO_DOWNLOAD_TYPES = new Set(['photo', 'sticker', 'voice']);

const WebPagePreview = (props: { media: MediaInfo; messageText?: string }) => {
  const url = () => {
    const urlMatch = props.messageText?.match(/(https?:\/\/[^\s]+)/);
    return props.media.webpage_url ?? (urlMatch ? urlMatch[1] : null);
  };
  const hasRich = () => Boolean(props.media.webpage_site_name || props.media.webpage_title || props.media.webpage_description);

  return (
    <Show when={hasRich()} fallback={
      // Fallback: minimal preview (no metadata available, e.g. desktop backend).
      <div class="media-webpage">
        <div class="webpage-icon">🔗</div>
        <div class="webpage-content">
          <div class="webpage-title">{t('link_preview')}</div>
          <Show when={url()}>
            {(href) => (
              <a href={href()} target="_blank" rel="noopener noreferrer" class="webpage-url">
                {href().length > 50 ? href().substring(0, 50) + '...' : href()}
              </a>
            )}
          </Show>
        </div>
      </div>
    }>
      {/* Rich card (Telegram-style) when the backend supplies page metadata. */}
      <a
        href={url() ?? undefined}
        target={url() ? '_blank' : undefined}
        rel="noopener noreferrer"
        class="media-webpage rich"
      >
        <Show when={props.media.webpage_site_name}><div class="webpage-site">{props.media.webpage_site_name}</div></Show>
        <Show when={props.media.webpage_title}><div class="webpage-title">{props.media.webpage_title}</div></Show>
        <Show when={props.media.webpage_description}><div class="webpage-desc">{props.media.webpage_description}</div></Show>
      </a>
    </Show>
  );
};

export const MediaAttachment = (props: MediaAttachmentProps) => {
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [loadedMedia, setLoadedMedia] = createSignal<MediaInfo | null>(null);
  const [viewerOpen, setViewerOpen] = createSignal(false);
  const [inViewport, setInViewport] = createSignal(false);
  let placeholder: HTMLDivElement | undefined;
  let downloading = false;
  const downloadMedia = useMediaQueue();

  const type = () => props.media.media_type;
  /** Automation services report what an attachment is, not its bytes: the card names it and the network that has it. */
  const elsewhere = () => automationNetworkOf(props.accountId);
  const shouldAutoDownload = () => !elsewhere() && AUTO_DOWNLOAD_TYPES.has(type());
  const needsDownload = () => (!props.media.file_path || props.media.file_path.trim() === '') && !loadedMedia();
  const currentMedia = () => loadedMedia() || props.media;
  const hasFile = () => Boolean(currentMedia().file_path && currentMedia().file_path!.trim() !== '');
  const fileSrc = () => convertFileSrc(currentMedia().file_path!);

  const doDownload = async () => {
    if (downloading || loadedMedia()) return;
    downloading = true;
    setLoading(true);
    try {
      // User asked for this file explicitly — jump ahead of queued auto-downloads.
      const result = await downloadMedia(props.accountId, props.chatId, props.messageId, { front: true }) as MediaInfo[] | null;
      if (result && result.length > 0) setLoadedMedia(result[0]);
    } catch {
      // Download failed — placeholder will show
    } finally {
      downloading = false;
      setLoading(false);
    }
  };

  // Auto-download is viewport-scoped: track whether the placeholder is actually
  // on screen. Virtualized rows also mount in the overscan area and transiently
  // while jumping/flinging through a chat — those must NOT trigger downloads.
  createEffect(
    () => shouldAutoDownload() && needsDownload() && !failed(),
    (watch) => {
      const el = placeholder;
      if (!watch || !el) return;
      const io = new IntersectionObserver(
        (entries) => setInViewport(entries.some((e) => e.isIntersecting)),
        { rootMargin: '100px 0px' },
      );
      io.observe(el);
      return () => io.disconnect();
    },
  );

  // Auto-download for photos/stickers/voice — only while visible (or just off-screen).
  createEffect(
    () => ({
      active: type() !== 'webpage' && shouldAutoDownload() && needsDownload() && inViewport() && !failed(),
      accountId: props.accountId,
      chatId: props.chatId,
      messageId: props.messageId,
    }),
    ({ active, accountId, chatId, messageId }) => {
      if (!active || downloading) return;

      let cancelled = false;
      // Small debounce so scrolling past a photo doesn't enqueue it.
      const timer = setTimeout(() => {
        if (cancelled) return;
        downloading = true;
        setLoading(true);
        downloadMedia(accountId, chatId, messageId)
          .then((result: MediaInfo[] | null) => {
            if (!cancelled && result && result.length > 0) setLoadedMedia(result[0]);
          })
          .catch((err) => {
            if (!cancelled && err !== 'cancelled') setFailed(true);
          })
          .finally(() => {
            downloading = false;
            if (!cancelled) setLoading(false);
          });
      }, 150);

      return () => {
        cancelled = true;
        clearTimeout(timer);
        // Left the viewport: if the download is still waiting in the queue, drop it.
        // An already-active download finishes and lands in the queue's result cache.
        cancelQueuedDownload(chatId, messageId);
      };
    },
  );

  const downloadLabel = () => {
    const media = props.media;
    switch (media.media_type) {
      case 'photo': return media.file_name || t('media_photo');
      case 'voice': return t('media_voice');
      case 'sticker': return t('media_sticker');
      case 'video': return t('media_video');
      case 'videonote': return t('media_videonote');
      case 'audio': return t('media_audio');
      case 'document': return media.file_name || t('media_document');
      default: return media.file_name || t('media_generic');
    }
  };

  return (
    <Switch>
      {/* WebPage preview */}
      <Match when={type() === 'webpage'}>
        <WebPagePreview media={props.media} messageText={props.messageText} />
      </Match>

      {/* Click-to-download placeholder for video/audio/document/videonote */}
      <Match when={!hasFile() && !shouldAutoDownload()}>
        <div class={['media-click-download', { 'view-elsewhere': !!elsewhere() }]} onClick={() => { if (!loading() && !elsewhere()) void doDownload(); }}>
          <Show when={loading()} fallback={
            <div class="media-download-prompt">
              <div class="media-download-icon">
                <Switch fallback={
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                }>
                  <Match when={type() === 'photo'}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
                  </Match>
                  <Match when={elsewhere() && type() !== 'video' && type() !== 'audio'}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                  </Match>
                  <Match when={type() === 'video' || type() === 'videonote'}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                  </Match>
                  <Match when={type() === 'audio'}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
                  </Match>
                </Switch>
              </div>
              <span class="media-download-label">
                {downloadLabel()}
                {props.media.file_size ? ` (${formatFileSize(props.media.file_size)})` : ''}
              </span>
              <span class="media-download-tap">{elsewhere() ? t('media_view_on', { network: elsewhere()! }) : t('tap_to_download')}</span>
            </div>
          }>
            <div class="media-download-progress">
              <div class="media-download-spinner" />
              <span>{t('downloading_type', { type: type() })}</span>
            </div>
          </Show>
        </div>
      </Match>

      {/* Auto-download placeholder (waiting-for-viewport / loading state for photo/sticker/voice) */}
      <Match when={!hasFile()}>
        <div class="media-placeholder" ref={(el) => { placeholder = el; }}>
          <Show when={!failed()} fallback={<div>{t('failed_to_load', { type: type() })}</div>}>
            <div class="media-download-progress" role="status" aria-label={t('loading_type', { type: type() })}>
              <Show when={type() === 'voice' || type() === 'audio'} fallback={
                <Skeleton class="sk-media" width={220} height={type() === 'sticker' ? 160 : 150} radius={12} />
              }>
                <Skeleton class="sk-media" width={200} height={40} radius={20} />
              </Show>
            </div>
          </Show>
        </div>
      </Match>

      <Match when={type() === 'photo'}>
        <div class="media-photo">
          <img
            src={fileSrc()}
            alt={currentMedia().file_name || 'Photo'}
            loading="lazy"
            style={{ 'max-width': '100%', 'border-radius': '8px' }}
            onClick={() => setViewerOpen(true)}
          />
          <Show when={viewerOpen()}>
            <ImageViewer
              src={fileSrc()}
              alt={currentMedia().file_name || 'Photo'}
              caption={props.messageText}
              onClose={() => setViewerOpen(false)}
            />
          </Show>
        </div>
      </Match>

      <Match when={type() === 'video' || type() === 'videonote'}>
        <div class="media-video">
          <video src={fileSrc()} controls style={{ 'max-width': '100%', 'border-radius': '8px' }} />
        </div>
      </Match>

      <Match when={type() === 'voice'}>
        <VoiceMessage
          fileSrc={fileSrc()}
          filePath={currentMedia().file_path!}
          chatId={props.chatId}
          messageId={props.messageId}
        />
      </Match>

      {/* Regular audio files (music) */}
      <Match when={type() === 'audio'}>
        <div class="media-audio">
          <audio src={fileSrc()} controls style={{ 'width': '100%' }} />
          <Show when={currentMedia().file_name}><div class="file-name">{currentMedia().file_name}</div></Show>
        </div>
      </Match>

      <Match when={type() === 'document'}>
        <div class="media-document">
          <a href={fileSrc()} download={currentMedia().file_name} class="document-link">
            📄 {currentMedia().file_name || 'Document'}
            {currentMedia().file_size ? ` (${formatFileSize(currentMedia().file_size!)})` : ''}
          </a>
        </div>
      </Match>

      <Match when={type() === 'sticker'}>
        <div class="media-sticker">
          <img src={fileSrc()} alt={t('media_sticker')} style={{ 'max-width': '200px', 'max-height': '200px' }} />
        </div>
      </Match>

      <Match when={true}>
        <div class="media-other">
          <a href={fileSrc()} download={currentMedia().file_name}>
            📎 {currentMedia().file_name || currentMedia().media_type}
          </a>
        </div>
      </Match>
    </Switch>
  );
};
