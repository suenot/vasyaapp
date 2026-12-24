import { createEffect, createMemo, createSignal, Match, onCleanup, Show, Switch } from 'solid-js';
import { getTransport, sendMedia } from '../../transport';
import { DEFAULT_CHAT_TRANSLATION, translationSessionKey, translationChatKey, useTranslationStore } from '../../store/translationStore';
import { useComposerDraftStore, EMPTY_COMPOSER_DRAFT } from '../../store/composerDraftStore';
import { stepEditTarget } from '../../services/editNavigation';
import { canClearSentDraft, prepareOutgoingText } from '../../services/translationRuntime';
import { readImage } from '@tauri-apps/plugin-clipboard-manager';
import { useMessagesStore } from '../../store/messagesStore';
import { Message } from '../../types/telegram';
import { t } from '../../i18n';
import { createHold, HOLD_MS } from '../../utils/longPress';
import type { TranslationTarget } from '../../utils/peerLanguage';
import { SendLanguagePicker } from './SendLanguagePicker';
import { VoiceRecorder } from './VoiceRecorder';
import { toVoiceNote } from '../../services/oggOpus';
import { AttachmentMenu } from './AttachmentMenu';
import { CameraCapture } from './CameraCapture';
import { Icon } from '../UI/Icon';
import { isPublicKind } from '../../transport/automationNetworks';
import { providerOf } from '../../transport/providerRegistry';
import { focusOnMount } from '../../ui/focus';
import './MessageInput.css';

interface MessageInputProps {
  accountId: string;
  chatId: number;
  topicId?: number;
  onMessageSent?: (message: Message) => void;
  /** The languages a held send offers (app, English, contact). Empty: holding does nothing special. */
  targets?: TranslationTarget[];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Convert RGBA pixel data to PNG Blob via OffscreenCanvas */
async function rgbaToPngBlob(rgba: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imageData, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}

export const MessageInput = (props: MessageInputProps) => {
  const composer = useComposerDraftStore();
  const currentContext = createMemo(() => `${translationSessionKey()}:${translationChatKey(props.accountId, props.chatId)}:${props.topicId ?? ''}`);
  const draft = createMemo(() => composer.drafts[currentContext()] ?? EMPTY_COMPOSER_DRAFT);
  const text = () => draft().text;
  const mediaFile = () => draft().file;
  const setText = (value: string) => useComposerDraftStore.getState().update(currentContext(), { text: value });
  const setMediaFile = (file: File | null) => useComposerDraftStore.getState().update(currentContext(), { file });
  const [localSending, setSending] = createSignal(false);
  const sending = () => localSending() || draft().sending;
  const [translating, setTranslating] = createSignal(false);
  let sendGuard = false;
  let mounted = true;
  onCleanup(() => { mounted = false; });
  const [mediaPreview, setMediaPreview] = createSignal<string | null>(null);
  createEffect(mediaFile, (file) => {
    if (!file) { setMediaPreview(null); return; }
    const url = URL.createObjectURL(file); setMediaPreview(url);
    return () => URL.revokeObjectURL(url);
  });
  const [isRecording, setIsRecording] = createSignal(false);
  const [attachMenuOpen, setAttachMenuOpen] = createSignal(false);
  const [cameraOpen, setCameraOpen] = createSignal(false);

  let textarea: HTMLTextAreaElement | undefined;

  // Grow with the text up to the CSS max-height; an empty or one-line field keeps its natural height.
  createEffect(text, (value) => {
    const el = textarea;
    if (!el) return;
    el.style.height = '';
    if (!value.includes('\n') && el.scrollHeight <= el.clientHeight) return;
    const cs = getComputedStyle(el);
    const pad = cs.boxSizing === 'content-box' ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 0;
    el.style.height = `${el.scrollHeight - pad}px`;
  });
  let photoInput: HTMLInputElement | undefined;
  let fileInput: HTMLInputElement | undefined;

  // When virtual keyboard opens on mobile, scroll messages to bottom after layout adjusts
  const vv = window.visualViewport;
  if (vv) {
    const handleResize = () => {
      // Scroll the nearest scrollable ancestor (.messages-container) to bottom
      const wrapper = textarea?.closest('.content');
      const container = wrapper?.querySelector('.messages-container');
      if (container) {
        requestAnimationFrame(() => {
          container.scrollTop = container.scrollHeight;
        });
      }
    };
    vv.addEventListener('resize', handleResize);
    onCleanup(() => vv.removeEventListener('resize', handleResize));
  }

  const messagesApi = () => useMessagesStore.getState();

  /** The chat is a public comment thread: the composer says so, and only then may the text be published. */
  const publicReply = () => isPublicKind(providerOf(props.accountId));

  const [dragOver, setDragOver] = createSignal(false);

  const clearMedia = () => {
    setMediaFile(null);
  };

  /** Set media from a File object */
  const applyMediaFile = (file: File) => {
    setMediaFile(file);
  };

  /** Try reading image from native Tauri clipboard */
  const tryNativeClipboard = async () => {
    try {
      const img = await readImage();
      const { width, height } = await img.size();
      if (width === 0 || height === 0) return false;
      const rgba = await img.rgba();
      const blob = await rgbaToPngBlob(rgba, width, height);
      const file = new File([blob], `clipboard_${Date.now()}.png`, { type: 'image/png' });
      applyMediaFile(file);
      return true;
    } catch {
      return false;
    }
  };

  const handlePaste = async (e: ClipboardEvent) => {
    // Layer 1: standard clipboardData.items (works in Chromium-based webviews)
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            applyMediaFile(file);
            return;
          }
        }
      }
    }

    // Layer 2: clipboardData.files (some WebViews put images here instead)
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        if (files[i].type.startsWith('image/')) {
          e.preventDefault();
          applyMediaFile(files[i]);
          return;
        }
      }
    }

    // Layer 3: native Tauri clipboard API (reads system clipboard directly)
    const found = await tryNativeClipboard();
    if (found) {
      e.preventDefault();
    }
  };

  /** Handle drag-and-drop files */
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      applyMediaFile(files[0]);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const sendMediaBytes = async (file: File, captionText: string, extra?: Record<string, string>) => {
    // Raw IPC body: bytes go over the bridge as-is instead of a JSON number
    // array (~4x smaller payload, no per-byte parsing). Metadata rides in
    // headers; values are percent-encoded because headers must be ASCII.
    const buffer = await file.arrayBuffer();
    const headers: Record<string, string> = {
      'x-account-id': props.accountId,
      'x-chat-id': String(props.chatId),
      'x-file-name': encodeURIComponent(file.name),
      'x-mime-type': file.type || 'application/octet-stream',
    };
    if (captionText) headers['x-caption'] = encodeURIComponent(captionText);
    Object.assign(headers, extra);

    return sendMedia<Message>(new Uint8Array(buffer), headers);
  };

  // Held Enter or held send button (1.5 s): choose the language to send in.
  const [pickerOpen, setPickerOpen] = createSignal(false);
  const hold = createHold(HOLD_MS, () => setPickerOpen(true));
  onCleanup(() => hold.reset());
  const holdable = () => (props.targets?.length ?? 0) > 0 && canSend() && !sending();
  const pick = (target: string | null) => {
    setPickerOpen(false);
    textarea?.focus();
    void handleSend(target);
  };

  /** `translateTo`: undefined follows the chat's setting; null sends as typed; a language translates to it. */
  const handleSend = async (translateTo?: string | null) => {
    const accountId = props.accountId;
    const chatId = props.chatId;
    const topicId = props.topicId;
    const isPublic = publicReply();
    const trimmedText = text().trim();
    const currentMedia = mediaFile();
    if ((!trimmedText && !currentMedia) || sending() || sendGuard) return;
    sendGuard = true;
    const captured = { context: currentContext(), revision: draft().revision };
    const backend = translationSessionKey();
    const settingsGeneration = useTranslationStore.getState().generation;
    const backendUnchanged = () => translationSessionKey() === backend && useTranslationStore.getState().generation === settingsGeneration;
    const active = () => mounted && currentContext() === captured.context;
    const preferences = useTranslationStore.getState().chats[translationChatKey(accountId, chatId)] ?? DEFAULT_CHAT_TRANSLATION;
    const pending = useComposerDraftStore.getState().drafts[captured.context] ?? EMPTY_COMPOSER_DRAFT;
    const editing = pending.editing; const replyTo = pending.replyTo;
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    let optimistic = false;
    setSending(true); useComposerDraftStore.getState().update(captured.context, { error: null, sending: true });
    const outgoingTarget = translateTo === undefined ? (preferences.outgoingEnabled ? preferences.outgoingTarget.trim() : null) : translateTo;
    setTranslating(!!outgoingTarget && !!trimmedText);
    try {
      const transport = getTransport();
      if (translateTo === undefined && preferences.outgoingEnabled && !outgoingTarget) throw new Error('Choose an outgoing translation language.');
      const prepared = await prepareOutgoingText(trimmedText, outgoingTarget,
        async (source, targetLanguage) => (await transport.call<{ text: string }>('translate_text', { text: source, targetLanguage })).text, backendUnchanged);
      if (editing) {
        if (currentMedia) throw new Error('A sent message with a file cannot be edited here.');
        await transport.call('edit_message', { accountId, chatId, messageId: editing.id, text: prepared });
        useMessagesStore.getState().updateMessage(chatId, editing.id, { text: prepared });
        if (prepared !== trimmedText) useTranslationStore.getState().rememberOriginal(accountId, chatId, editing.id, trimmedText);
        useComposerDraftStore.getState().update(captured.context, { text: '', editing: null, error: null });
        return;
      }
      if (active()) { setTranslating(false); messagesApi().addOptimisticMessage(chatId, tempId, prepared || (currentMedia ? '📎 ' + currentMedia.name : prepared)); optimistic = true; }
      let sentMessage: Message;
      if (currentMedia) {
        const buffer = await currentMedia.arrayBuffer();
        if (!backendUnchanged()) throw new Error('Connection changed. Attachment was not sent.');
        const headers: Record<string, string> = { 'x-account-id': accountId, 'x-chat-id': String(chatId), 'x-file-name': encodeURIComponent(currentMedia.name), 'x-mime-type': currentMedia.type || 'application/octet-stream' };
        if (prepared) headers['x-caption'] = encodeURIComponent(prepared);
        sentMessage = await transport.sendMedia<Message>(new Uint8Array(buffer), headers);
      } else {
        sentMessage = await transport.call<Message>('send_message', { accountId, chatId, text: prepared, topicId, replyToMessageId: replyTo?.id, public: isPublic });
      }
      const latest = useComposerDraftStore.getState().drafts[captured.context] ?? EMPTY_COMPOSER_DRAFT;
      if (canClearSentDraft(captured, { context: captured.context, revision: latest.revision })) {
        useComposerDraftStore.getState().update(captured.context, { text: '', file: null, error: null, replyTo: null });
      }
      if (prepared !== trimmedText && trimmedText && sentMessage?.id != null) useTranslationStore.getState().rememberOriginal(accountId, chatId, sentMessage.id, trimmedText);
      if (active()) {
        if (optimistic) messagesApi().confirmOptimisticMessage(chatId, tempId, sentMessage);
        props.onMessageSent?.(sentMessage);
      }
    } catch (error) {
      if (active()) {
        if (optimistic) messagesApi().failOptimisticMessage(chatId, tempId);
      }
      useComposerDraftStore.getState().update(captured.context, { error: error instanceof Error ? error.message : String(error) });
    } finally {
      sendGuard = false;
      useComposerDraftStore.getState().update(captured.context, { sending: false });
      if (mounted) { setSending(false); setTranslating(false); }
    }
  };

  const handleKeyUp = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    if (hold.end()) void handleSend();
    else hold.reset();
  };

  // Up / Down walk over own messages to edit them (Telegram, Claude Code); Esc leaves edit mode.
  const handleKeyDown = (e: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.repeat || pickerOpen()) return;
      // With languages to offer, Enter sends when released; held for 1.5 s it opens the language choice instead.
      if (holdable()) hold.start();
      else void handleSend();
      return;
    }
    const context = currentContext();
    const cur = useComposerDraftStore.getState().drafts[context] ?? EMPTY_COMPOSER_DRAFT;
    if (e.key === 'Escape' && cur.editing) {
      e.preventDefault();
      useComposerDraftStore.getState().update(context, { editing: null, text: '', error: null });
      return;
    }
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || sending()) return;
    const el = e.currentTarget;
    const up = e.key === 'ArrowUp';
    if (!cur.editing) {
      if (!up || cur.text !== '' || cur.file) return;
    } else {
      if (el.selectionStart !== el.selectionEnd) return;
      // Inside a multi-line text the arrows move the caret; they switch messages only on the first / last line.
      if (up ? el.value.lastIndexOf('\n', el.selectionStart - 1) !== -1 && el.selectionStart > 0 : el.value.indexOf('\n', el.selectionEnd) !== -1) return;
    }
    const messages = useMessagesStore.getState().messagesByChat[props.chatId] ?? [];
    const next = stepEditTarget(messages, cur.editing?.id ?? null, up ? 'up' : 'down');
    if (next === null) return;
    e.preventDefault();
    if (next === 'exit') {
      useComposerDraftStore.getState().update(context, { editing: null, text: '', error: null });
      return;
    }
    const target = messages.find((m) => m.id === next);
    if (!target) return;
    useComposerDraftStore.getState().update(context, { editing: { id: next }, replyTo: null, text: target.text ?? '', error: null });
    setTimeout(() => { const el2 = textarea; if (el2) el2.setSelectionRange(el2.value.length, el2.value.length); }, 0);
  };

  // Voice recording handlers
  const handleVoiceRecordingComplete = async (blob: Blob, measuredSeconds: number) => {
    setIsRecording(false);
    const chatId = props.chatId;

    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    messagesApi().addOptimisticMessage(chatId, tempId, t('voice_recording'));
    setSending(true);

    try {
      // Messengers play voice notes only as Ogg Opus with a length; the recording is repacked to it.
      const note = await toVoiceNote(blob, measuredSeconds);
      const sentMessage = await sendMediaBytes(note.file, '', note.voice ? { 'x-voice': '1', 'x-duration': String(note.seconds) } : undefined);
      messagesApi().confirmOptimisticMessage(chatId, tempId, sentMessage);
      props.onMessageSent?.(sentMessage);
    } catch (error) {
      console.error('[MessageInput] Failed to send voice message:', error);
      messagesApi().failOptimisticMessage(chatId, tempId);
    } finally {
      if (mounted) setSending(false);
    }
  };

  const handleFileInputChange = (e: Event & { currentTarget: HTMLInputElement }) => {
    const file = e.currentTarget.files?.[0];
    if (file) {
      applyMediaFile(file);
    }
    // Reset input so the same file can be selected again
    e.currentTarget.value = '';
  };

  const canSend = () => !!text().trim() || !!mediaFile();

  return (
    <div
      class={`message-input-wrapper${dragOver() ? ' drag-over' : ''}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={() => setDragOver(false)}
    >
      <Show when={dragOver()}>
        <div class="drop-overlay">{t('drop_to_attach')}</div>
      </Show>
      <Show when={mediaPreview()}>
        {(preview) => (
          <div class="media-preview-container">
            <div class="media-preview-item">
              <Switch
                fallback={
                  <div class="file-preview">
                    <span class="file-icon">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                    </span>
                    <span class="file-name">{mediaFile()?.name}</span>
                    <Show when={mediaFile()}>{(file) => <span class="file-size">{formatFileSize(file().size)}</span>}</Show>
                  </div>
                }
              >
                <Match when={mediaFile()?.type.startsWith('image/')}>
                  <img src={preview()} alt={t('media_photo')} />
                </Match>
                <Match when={mediaFile()?.type.startsWith('video/')}>
                  <video src={preview()} class="media-preview-video" muted />
                </Match>
              </Switch>
              <button class="remove-media" onClick={clearMedia} title={t('cancel')}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </Show>
      <Show when={draft().error}><div role="alert" style={{ 'padding': '8px 16px', 'color': 'var(--text-danger, #d64a4a)' }}>{draft().error}</div></Show>
      <Show when={draft().replyTo || draft().editing}>
        <div class="composer-context" role="status" style={{ 'display': 'flex', 'align-items': 'center', 'gap': '8px', 'padding': '6px 16px', 'font-size': '13px', 'color': 'var(--text-secondary)' }}>
          <span style={{ 'flex': 1, 'min-width': 0, 'overflow': 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' }}>
            {draft().editing ? t('message_editing') : t('message_reply_to') + ': ' + (draft().replyTo?.preview ?? '')}
          </span>
          <button type="button" aria-label={t('message_cancel_context')} onClick={() => useComposerDraftStore.getState().update(currentContext(), draft().editing ? { editing: null, replyTo: null, text: '' } : { replyTo: null })}
            style={{ 'border': 0, 'background': 'none', 'color': 'inherit', 'cursor': 'pointer', 'font-size': '16px' }}>×</button>
        </div>
      </Show>
      <Show when={translating()}><div role="status" style={{ 'padding': '6px 16px', 'opacity': 0.8 }}>{t('translation_sending')}</div></Show>
      <Show when={publicReply()}>
        <div class="public-reply-notice" id="public-reply-notice"><Icon name="globe" size={14} />{t('public_replies_notice')}</div>
      </Show>
      <div class="message-input-container">
        <Show when={pickerOpen()}>
          <SendLanguagePicker targets={props.targets ?? []} onPick={pick} onClose={() => { setPickerOpen(false); textarea?.focus(); }} />
        </Show>
        {/* Attachment button */}
        <div class="attach-btn-wrapper">
          <button
            class={`attach-btn${attachMenuOpen() ? ' active' : ''}`}
            onClick={() => setAttachMenuOpen((prev) => !prev)}
            title={t('attach_file')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <AttachmentMenu
            isOpen={attachMenuOpen()}
            onClose={() => setAttachMenuOpen(false)}
            onSelectPhoto={() => { setAttachMenuOpen(false); photoInput?.click(); }}
            onSelectDocument={() => { setAttachMenuOpen(false); fileInput?.click(); }}
            onSelectCamera={() => { setAttachMenuOpen(false); setCameraOpen(true); }}
          />
        </div>

        <Show when={!isRecording()}>
            <textarea
              ref={(el) => { textarea = el; focusOnMount(el); }}
              class="message-input bare-input"
              placeholder={mediaPreview() ? t('add_caption') : publicReply() ? t('write_public_reply') : t('write_message')}
              aria-describedby={publicReply() ? 'public-reply-notice' : undefined}
              value={text()}
              onInput={(e) => setText(e.currentTarget.value)}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              onBlur={() => hold.reset()}
              onPaste={(e) => void handlePaste(e)}
              rows={1}
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
            />
        </Show>
        {/* One recorder in one place: the mic button that starts a recording is the same component that
            then shows it, so the recording survives the switch (two instances lost it and sent an empty file). */}
        <Show
          when={isRecording() || !canSend()}
          fallback={
              <button
                class="send-button"
                // Pointer: a short press sends on release, a hold opens the language choice. Keyboard activation has no pointer events.
                onPointerDown={(e) => { if (e.button === 0 && holdable()) hold.start(); }}
                onPointerUp={(e) => { if (e.button === 0 && hold.end()) void handleSend(); }}
                onPointerLeave={() => hold.reset()}
                onPointerCancel={() => hold.reset()}
                onContextMenu={(e) => { if ((props.targets?.length ?? 0) > 0) e.preventDefault(); }}
                onClick={(e) => { if (e.detail === 0 || (props.targets?.length ?? 0) === 0) void handleSend(); }}
                disabled={!canSend() || sending()}
                title={(props.targets?.length ?? 0) > 0 ? t('send_hold_translate') : t('send_enter')}
              >
                <Show
                  when={sending()}
                  fallback={
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M22 2L11 13" />
                      <path d="M22 2L15 22L11 13L2 9L22 2Z" />
                    </svg>
                  }
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="spin">
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                  </svg>
                </Show>
              </button>
          }
        >
              <VoiceRecorder
                onRecordingComplete={(blob, seconds) => void handleVoiceRecordingComplete(blob, seconds)}
                onCancel={() => setIsRecording(false)}
                isRecording={isRecording()}
                onStartRecording={() => setIsRecording(true)}
              />
        </Show>
      </div>

      {/* Hidden file inputs */}
      <input
        ref={(el) => { photoInput = el; }}
        type="file"
        accept="image/*,video/*"
        style={{ 'display': 'none' }}
        onChange={handleFileInputChange}
      />
      <input
        ref={(el) => { fileInput = el; }}
        type="file"
        style={{ 'display': 'none' }}
        onChange={handleFileInputChange}
      />

      {/* Camera capture modal */}
      <CameraCapture
        isOpen={cameraOpen()}
        onCapture={applyMediaFile}
        onClose={() => setCameraOpen(false)}
      />
    </div>
  );
};
