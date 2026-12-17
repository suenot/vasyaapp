import { createMemo, createSignal, For, Show } from 'solid-js';
import { useSttStore, type WhisperProgress } from '../../store/sttStore';
import { useTauriEvent } from '../../hooks/useTauriEvent';
import { t, type TranslationKey } from '../../i18n';
import './VoiceMessage.css';

interface VoiceMessageProps {
    fileSrc: string;
    filePath: string;
    chatId: number;
    messageId: number;
}

const PROGRESS_KEYS: Record<string, TranslationKey> = {
    loading_model: 'stt_loading_model',
    model_loaded: 'stt_model_loaded',
    converting_audio: 'stt_converting_audio',
    ffmpeg_converting: 'stt_ffmpeg_converting',
    audio_ready: 'stt_audio_ready',
    transcribing: 'stt_transcribing',
    extracting_text: 'stt_extracting_text',
    done: 'stt_done',
};

export const VoiceMessage = (props: VoiceMessageProps) => {
    const stt = useSttStore();
    const key = () => `${props.chatId}_${props.messageId}`;

    // Fine-grained reads: this voice message only updates when *its own*
    // transcription state changes, not when any other message is transcribed.
    const text = () => stt.transcriptions[key()];
    const error = () => stt.errors[key()];
    const isTranscribing = createMemo(() => stt.transcribing.has(key()));
    // Only the message currently being transcribed reads progress.
    const whisperProgress = () => (isTranscribing() ? stt.whisperProgress : null);

    let audio: HTMLAudioElement | undefined;
    const [isPlaying, setIsPlaying] = createSignal(false);
    const [duration, setDuration] = createSignal(0);
    const [currentTime, setCurrentTime] = createSignal(0);

    // Register the whisper-progress listener only while this message is being
    // transcribed — avoids one engine listener per voice message in the list.
    useTauriEvent<WhisperProgress>('whisper-progress', (payload) => {
        const { setWhisperProgress } = useSttStore.getState();
        setWhisperProgress(payload);
        if (payload.event === 'done') {
            // Clear progress shortly after done
            setTimeout(() => useSttStore.getState().setWhisperProgress(null), 500);
        }
    }, isTranscribing);

    const formattedTime = () => {
        const raw = isPlaying() || currentTime() > 0 ? currentTime() : duration();
        const time = Number.isFinite(raw) ? raw : 0;
        const mins = Math.floor(time / 60);
        const secs = Math.floor(time % 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    };

    // Fake waveform bars, made once per mount (height 20-80%).
    const bars = Array.from({ length: 30 }, () => 20 + Math.random() * 60);

    const togglePlay = () => {
        if (!audio) return;
        if (isPlaying()) {
            audio.pause();
        } else {
            void audio.play();
        }
        setIsPlaying(!isPlaying());
    };

    const handleTranscribe = () => {
        if (text() || isTranscribing()) return;
        const store = useSttStore.getState();
        if (error()) store.clearError(key());
        store.setWhisperProgress(null);
        void store.transcribe(props.chatId, props.messageId, props.filePath);
    };

    const handleTimeUpdate = () => {
        if (audio) setCurrentTime(audio.currentTime);
    };

    const handleEnded = () => {
        setIsPlaying(false);
        setCurrentTime(0);
    };

    const handleLoadedMetadata = () => {
        const el = audio;
        if (!el) return;
        if (Number.isFinite(el.duration)) {
            setDuration(el.duration);
            return;
        }
        // Files without a length in their header (browser WebM recordings) report Infinity until the
        // player has seen the end: seek far past it once, read the length, then go back to the start.
        const onDurationChange = () => {
            if (!Number.isFinite(el.duration)) return;
            el.removeEventListener('durationchange', onDurationChange);
            setDuration(el.duration);
            el.currentTime = 0;
        };
        el.addEventListener('durationchange', onDurationChange);
        el.currentTime = 1e9;
    };

    // Determine active bars based on progress
    const activeBarsCount = () => (duration() > 0 ? Math.floor((currentTime() / duration()) * bars.length) : 0);

    // Progress label for current step
    const progressLabel = () => {
        const progress = whisperProgress();
        if (!isTranscribing() || !progress) return null;
        return PROGRESS_KEYS[progress.event] ? t(PROGRESS_KEYS[progress.event]) : t('stt_processing');
    };

    return (
        <div class="voice-message">
            <audio
                ref={(el) => { audio = el; }}
                src={props.fileSrc}
                onTimeUpdate={handleTimeUpdate}
                onEnded={handleEnded}
                onLoadedMetadata={handleLoadedMetadata}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
            />

            <div class="voice-player">
                <button class="voice-play-button" onClick={togglePlay}>
                    <Show when={isPlaying()} fallback={
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polygon points="5 3 19 12 5 21 5 3"></polygon>
                        </svg>
                    }>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="6" y="4" width="4" height="16"></rect>
                            <rect x="14" y="4" width="4" height="16"></rect>
                        </svg>
                    </Show>
                </button>

                <div class="voice-waveform-container">
                    <div class="voice-waveform">
                        <For each={bars}>
                            {(height, index) => (
                                <div
                                    class={`waveform-bar ${index() < activeBarsCount() ? 'active' : ''}`}
                                    style={{ 'height': `${height}%` }}
                                />
                            )}
                        </For>
                    </div>
                    <div class="voice-meta">
                        <span>{formattedTime()}</span>
                    </div>
                </div>

                <button
                    class={`voice-stt-button ${text() ? 'active' : ''} ${error() ? 'error' : ''}`}
                    onClick={handleTranscribe}
                    disabled={isTranscribing()}
                    title={error() ? `${t('error')}: ${error()}` : text() ? t('stt_transcribed') : t('stt_transcribe')}
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                    </svg>
                </button>
            </div>

            <Show when={isTranscribing()}>
                <div class="voice-transcription-loading">
                    <div class="loading-dots">
                        <div class="loading-dot"></div>
                        <div class="loading-dot"></div>
                        <div class="loading-dot"></div>
                    </div>
                    <span>{progressLabel() || t('stt_transcribing')}</span>
                </div>
            </Show>

            <Show when={error()}>
                <div class="voice-transcription-error">
                    {error()}
                </div>
            </Show>

            <Show when={text()}>
                <div class="voice-transcription-container">
                    <div class="voice-transcription">{text()}</div>
                </div>
            </Show>
        </div>
    );
};
