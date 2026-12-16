import { useState, useCallback, useRef, useEffect, KeyboardEvent, ClipboardEvent, DragEvent } from 'react';
import { getTransport, sendMedia } from '../../transport';
import { DEFAULT_CHAT_TRANSLATION, translationSessionKey, translationChatKey, useTranslationStore } from '../../store/translationStore';
import { useComposerDraftStore, EMPTY_COMPOSER_DRAFT } from '../../store/composerDraftStore';
import { stepEditTarget } from '../../services/editNavigation';
import { canClearSentDraft, prepareOutgoingText } from '../../services/translationRuntime';
import { readImage } from '@tauri-apps/plugin-clipboard-manager';
import { useMessagesStore } from '../../store/messagesStore';
import { Message } from '../../types/telegram';
import { useTranslation } from '../../i18n';
import { VoiceRecorder } from './VoiceRecorder';
import { toVoiceNote } from '../../services/oggOpus';
import { AttachmentMenu } from './AttachmentMenu';
import { CameraCapture } from './CameraCapture';
import './MessageInput.css';

interface MessageInputProps {
  accountId: string;
  chatId: number;
  topicId?: number;
  onMessageSent?: (message: Message) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MessageInput = ({ accountId, chatId, topicId, onMessageSent }: MessageInputProps) => {
  const { t } = useTranslation();
  const currentContext = `${translationSessionKey()}:${translationChatKey(accountId, chatId)}:${topicId ?? ''}`;
  const draft = useComposerDraftStore(state => state.drafts[currentContext] ?? EMPTY_COMPOSER_DRAFT);
  const { text, file: mediaFile, error: sendError } = draft;
  const setText = useCallback((value: string) => useComposerDraftStore.getState().update(currentContext, { text: value }), [currentContext]);
  const setMediaFile = useCallback((file: File | null) => useComposerDraftStore.getState().update(currentContext, { file }), [currentContext]);
  const [localSending, setSending] = useState(false);
  const sending = localSending || draft.sending;
  const [translating, setTranslating] = useState(false);
  const sendGuard = useRef(false);
  const mountedRef = useRef(true);
  const contextRef = useRef(currentContext);
  contextRef.current = currentContext;
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!mediaFile) { setMediaPreview(null); return; }
    const url = URL.createObjectURL(mediaFile); setMediaPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaFile]);
  const [isRecording, setIsRecording] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // When virtual keyboard opens on mobile, scroll messages to bottom after layout adjusts
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleResize = () => {
      // Scroll the nearest scrollable ancestor (.messages-container) to bottom
      const wrapper = textareaRef.current?.closest('.content');
      const container = wrapper?.querySelector('.messages-container');
      if (container) {
        requestAnimationFrame(() => {
          container.scrollTop = container.scrollHeight;
        });
      }
    };
    vv.addEventListener('resize', handleResize);
    return () => vv.removeEventListener('resize', handleResize);
  }, []);

  const addOptimisticMessage = useMessagesStore((s) => s.addOptimisticMessage);
  const confirmOptimisticMessage = useMessagesStore((s) => s.confirmOptimisticMessage);
  const failOptimisticMessage = useMessagesStore((s) => s.failOptimisticMessage);

  const [dragOver, setDragOver] = useState(false);

  const clearMedia = useCallback(() => {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(null);
    setMediaPreview(null);
  }, [mediaPreview, setMediaFile]);

  /** Set media from a File object */
  const applyMediaFile = useCallback((file: File) => {
    clearMedia();
    setMediaFile(file);
  }, [clearMedia, setMediaFile]);

  /** Convert RGBA pixel data to PNG Blob via OffscreenCanvas */
  const rgbaToPngBlob = useCallback(async (rgba: Uint8Array, width: number, height: number): Promise<Blob> => {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d')!;
    const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
    ctx.putImageData(imageData, 0, 0);
    return canvas.convertToBlob({ type: 'image/png' });
  }, []);

  /** Try reading image from native Tauri clipboard */
  const tryNativeClipboard = useCallback(async () => {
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
  }, [applyMediaFile, rgbaToPngBlob]);

  const handlePaste = useCallback(async (e: ClipboardEvent<HTMLTextAreaElement>) => {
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
  }, [applyMediaFile, tryNativeClipboard]);

  /** Handle drag-and-drop files */
  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      applyMediaFile(files[0]);
    }
  }, [applyMediaFile]);

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const sendMediaBytes = useCallback(async (file: File, captionText: string, extra?: Record<string, string>) => {
    // Raw IPC body: bytes go over the bridge as-is instead of a JSON number
    // array (~4x smaller payload, no per-byte parsing). Metadata rides in
    // headers; values are percent-encoded because headers must be ASCII.
    const buffer = await file.arrayBuffer();
    const headers: Record<string, string> = {
      'x-account-id': accountId,
      'x-chat-id': String(chatId),
      'x-file-name': encodeURIComponent(file.name),
      'x-mime-type': file.type || 'application/octet-stream',
    };
    if (captionText) headers['x-caption'] = encodeURIComponent(captionText);
    Object.assign(headers, extra);

    return sendMedia<Message>(new Uint8Array(buffer), headers);
  }, [accountId, chatId]);

  const handleSend = useCallback(async () => {
    const trimmedText = text.trim();
    if ((!trimmedText && !mediaFile) || sending || sendGuard.current) return;
    sendGuard.current = true;
    const captured = { context: currentContext, revision: draft.revision };
    const backend = translationSessionKey();
    const settingsGeneration = useTranslationStore.getState().generation;
    const backendUnchanged = () => translationSessionKey() === backend && useTranslationStore.getState().generation === settingsGeneration;
    const active = () => mountedRef.current && contextRef.current === captured.context;
    const preferences = useTranslationStore.getState().chats[translationChatKey(accountId, chatId)] ?? DEFAULT_CHAT_TRANSLATION;
    const pending = useComposerDraftStore.getState().drafts[captured.context] ?? EMPTY_COMPOSER_DRAFT;
    const editing = pending.editing; const replyTo = pending.replyTo;
    const currentMedia = mediaFile;
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    let optimistic = false;
    setSending(true); useComposerDraftStore.getState().update(captured.context, { error: null, sending: true });
    setTranslating(preferences.outgoingEnabled && !!trimmedText);
    try {
      const transport = getTransport();
      if (preferences.outgoingEnabled && !preferences.outgoingTarget.trim()) throw new Error('Choose an outgoing translation language.');
      const prepared = await prepareOutgoingText(trimmedText, preferences.outgoingEnabled ? preferences.outgoingTarget.trim() : null,
        async (source, targetLanguage) => (await transport.call<{ text: string }>('translate_text', { text: source, targetLanguage })).text, backendUnchanged);
      if (editing) {
        if (currentMedia) throw new Error('A sent message with a file cannot be edited here.');
        await transport.call('edit_message', { accountId, chatId, messageId: editing.id, text: prepared });
        useMessagesStore.getState().updateMessage(chatId, editing.id, { text: prepared });
        if (prepared !== trimmedText) useTranslationStore.getState().rememberOriginal(accountId, chatId, editing.id, trimmedText);
        useComposerDraftStore.getState().update(captured.context, { text: '', editing: null, error: null });
        return;
      }
      if (active()) { setTranslating(false); addOptimisticMessage(chatId, tempId, prepared || (currentMedia ? '📎 ' + currentMedia.name : prepared)); optimistic = true; }
      let sentMessage: Message;
      if (currentMedia) {
        const buffer = await currentMedia.arrayBuffer();
        if (!backendUnchanged()) throw new Error('Connection changed. Attachment was not sent.');
        const headers: Record<string, string> = { 'x-account-id': accountId, 'x-chat-id': String(chatId), 'x-file-name': encodeURIComponent(currentMedia.name), 'x-mime-type': currentMedia.type || 'application/octet-stream' };
        if (prepared) headers['x-caption'] = encodeURIComponent(prepared);
        sentMessage = await transport.sendMedia<Message>(new Uint8Array(buffer), headers);
      } else {
        sentMessage = await transport.call<Message>('send_message', { accountId, chatId, text: prepared, topicId, replyToMessageId: replyTo?.id });
      }
      const latest = useComposerDraftStore.getState().drafts[captured.context] ?? EMPTY_COMPOSER_DRAFT;
      if (canClearSentDraft(captured, { context: captured.context, revision: latest.revision })) {
        useComposerDraftStore.getState().update(captured.context, { text: '', file: null, error: null, replyTo: null });
      }
      if (prepared !== trimmedText && trimmedText && sentMessage?.id != null) useTranslationStore.getState().rememberOriginal(accountId, chatId, sentMessage.id, trimmedText);
      if (active()) {
        if (optimistic) confirmOptimisticMessage(chatId, tempId, sentMessage);
        onMessageSent?.(sentMessage);
      }
    } catch (error) {
      if (active()) {
        if (optimistic) failOptimisticMessage(chatId, tempId);
      }
      useComposerDraftStore.getState().update(captured.context, { error: error instanceof Error ? error.message : String(error) });
    } finally {
      sendGuard.current = false;
      useComposerDraftStore.getState().update(captured.context, { sending: false });
      if (mountedRef.current) { setSending(false); setTranslating(false); }
    }
  }, [text, sending, mediaFile, accountId, chatId, topicId, currentContext, draft.revision, addOptimisticMessage, confirmOptimisticMessage, failOptimisticMessage, onMessageSent, clearMedia]);

  // Up / Down walk over own messages to edit them (Telegram, Claude Code); Esc leaves edit mode.
  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
      return;
    }
    const cur = useComposerDraftStore.getState().drafts[currentContext] ?? EMPTY_COMPOSER_DRAFT;
    if (e.key === 'Escape' && cur.editing) {
      e.preventDefault();
      useComposerDraftStore.getState().update(currentContext, { editing: null, text: '', error: null });
      return;
    }
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || sending) return;
    const el = e.currentTarget;
    const up = e.key === 'ArrowUp';
    if (!cur.editing) {
      if (!up || cur.text !== '' || cur.file) return;
    } else {
      if (el.selectionStart !== el.selectionEnd) return;
      // Inside a multi-line text the arrows move the caret; they switch messages only on the first / last line.
      if (up ? el.value.lastIndexOf('\n', el.selectionStart - 1) !== -1 && el.selectionStart > 0 : el.value.indexOf('\n', el.selectionEnd) !== -1) return;
    }
    const messages = useMessagesStore.getState().messagesByChat[chatId] ?? [];
    const next = stepEditTarget(messages, cur.editing?.id ?? null, up ? 'up' : 'down');
    if (next === null) return;
    e.preventDefault();
    if (next === 'exit') {
      useComposerDraftStore.getState().update(currentContext, { editing: null, text: '', error: null });
      return;
    }
    const target = messages.find((m) => m.id === next);
    if (!target) return;
    useComposerDraftStore.getState().update(currentContext, { editing: { id: next }, replyTo: null, text: target.text ?? '', error: null });
    setTimeout(() => { const t = textareaRef.current; if (t) t.setSelectionRange(t.value.length, t.value.length); }, 0);
  }, [handleSend, currentContext, chatId, sending]);

  // Voice recording handlers
  const handleVoiceRecordingComplete = useCallback(async (blob: Blob, measuredSeconds: number) => {
    setIsRecording(false);

    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    addOptimisticMessage(chatId, tempId, t('voice_recording'));
    setSending(true);

    try {
      // Messengers play voice notes only as Ogg Opus with a length; the recording is repacked to it.
      const note = await toVoiceNote(blob, measuredSeconds);
      const sentMessage = await sendMediaBytes(note.file, '', note.voice ? { 'x-voice': '1', 'x-duration': String(note.seconds) } : undefined);
      confirmOptimisticMessage(chatId, tempId, sentMessage);
      onMessageSent?.(sentMessage);
    } catch (error) {
      console.error('[MessageInput] Failed to send voice message:', error);
      failOptimisticMessage(chatId, tempId);
    } finally {
      setSending(false);
    }
  }, [chatId, addOptimisticMessage, confirmOptimisticMessage, failOptimisticMessage, onMessageSent, sendMediaBytes, t]);

  const handleVoiceCancel = useCallback(() => {
    setIsRecording(false);
  }, []);

  const handleStartRecording = useCallback(() => {
    setIsRecording(true);
  }, []);

  // Attachment menu handlers
  const handleAttachToggle = useCallback(() => {
    setAttachMenuOpen((prev) => !prev);
  }, []);

  const handleSelectPhoto = useCallback(() => {
    setAttachMenuOpen(false);
    photoInputRef.current?.click();
  }, []);

  const handleSelectDocument = useCallback(() => {
    setAttachMenuOpen(false);
    fileInputRef.current?.click();
  }, []);

  const handleSelectCamera = useCallback(() => {
    setAttachMenuOpen(false);
    setCameraOpen(true);
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      applyMediaFile(file);
    }
    // Reset input so the same file can be selected again
    e.target.value = '';
  }, [applyMediaFile]);

  const handleCameraCapture = useCallback((file: File) => {
    applyMediaFile(file);
  }, [applyMediaFile]);

  return (
    <div
      class={`message-input-wrapper${dragOver ? ' drag-over' : ''}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      {dragOver && (
        <div class="drop-overlay">{t('drop_to_attach')}</div>
      )}
      {mediaPreview && (
        <div class="media-preview-container">
          <div class="media-preview-item">
            {mediaFile?.type.startsWith('image/') ? (
              <img src={mediaPreview} alt={t('media_photo')} />
            ) : mediaFile?.type.startsWith('video/') ? (
              <video src={mediaPreview} class="media-preview-video" muted />
            ) : (
              <div class="file-preview">
                <span class="file-icon">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                </span>
                <span class="file-name">{mediaFile?.name}</span>
                {mediaFile && <span class="file-size">{formatFileSize(mediaFile.size)}</span>}
              </div>
            )}
            <button class="remove-media" onClick={clearMedia} title={t('cancel')}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {sendError && <div role="alert" style={{ 'padding': '8px 16px', 'color': 'var(--text-danger, #d64a4a)' }}>{sendError}</div>}
      {(draft.replyTo || draft.editing) && (
        <div class="composer-context" role="status" style={{ 'display': 'flex', 'align-items': 'center', 'gap': '8px', 'padding': '6px 16px', 'font-size': '13px', 'color': 'var(--text-secondary)' }}>
          <span style={{ 'flex': 1, 'min-width': 0, 'overflow': 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' }}>
            {draft.editing ? t('message_editing') : t('message_reply_to') + ': ' + (draft.replyTo?.preview ?? '')}
          </span>
          <button type="button" aria-label={t('message_cancel_context')} onClick={() => useComposerDraftStore.getState().update(currentContext, draft.editing ? { editing: null, replyTo: null, text: '' } : { replyTo: null })}
            style={{ 'border': 0, 'background': 'none', 'color': 'inherit', 'cursor': 'pointer', 'font-size': '16px' }}>×</button>
        </div>
      )}
      {translating && <div role="status" style={{ 'padding': '6px 16px', 'opacity': 0.8 }}>{t('translation_sending')}</div>}
      <div class="message-input-container">
        {/* Attachment button */}
        <div class="attach-btn-wrapper">
          <button
            class={`attach-btn${attachMenuOpen ? ' active' : ''}`}
            onClick={handleAttachToggle}
            title={t('attach_file')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <AttachmentMenu
            isOpen={attachMenuOpen}
            onClose={() => setAttachMenuOpen(false)}
            onSelectPhoto={handleSelectPhoto}
            onSelectDocument={handleSelectDocument}
            onSelectCamera={handleSelectCamera}
          />
        </div>

        {!isRecording && (
            <textarea
              ref={textareaRef}
              class="message-input"
              placeholder={mediaPreview ? t('add_caption') : t('write_message')}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              rows={1}
              autoFocus
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck={false}
            />
        )}
        {/* One recorder in one place: the mic button that starts a recording is the same component that
            then shows it, so the recording survives the switch (two instances lost it and sent an empty file). */}
        {isRecording || (!text.trim() && !mediaFile) ? (
              <VoiceRecorder
                onRecordingComplete={handleVoiceRecordingComplete}
                onCancel={handleVoiceCancel}
                isRecording={isRecording}
                onStartRecording={handleStartRecording}
              />
            ) : (
              <button
                class="send-button"
                onClick={handleSend}
                disabled={(!text.trim() && !mediaFile) || sending}
                title={t('send_enter')}
              >
                {sending ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="spin">
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22 2L11 13" />
                    <path d="M22 2L15 22L11 13L2 9L22 2Z" />
                  </svg>
                )}
              </button>
            )}
      </div>

      {/* Hidden file inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*,video/*"
        style={{ 'display': 'none' }}
        onChange={handleFileInputChange}
      />
      <input
        ref={fileInputRef}
        type="file"
        style={{ 'display': 'none' }}
        onChange={handleFileInputChange}
      />

      {/* Camera capture modal */}
      <CameraCapture
        isOpen={cameraOpen}
        onCapture={handleCameraCapture}
        onClose={() => setCameraOpen(false)}
      />
    </div>
  );
};
