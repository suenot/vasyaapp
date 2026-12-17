import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js';
import { t } from '../../i18n';
import './VoiceRecorder.css';

interface VoiceRecorderProps {
  onRecordingComplete: (blob: Blob, duration: number) => void;
  onCancel: () => void;
  isRecording: boolean;
  onStartRecording: () => void;
}

const BARS = 30;
const silence = () => new Array<number>(BARS).fill(0);

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const VoiceRecorder = (props: VoiceRecorderProps) => {
  const [duration, setDuration] = createSignal(0);
  const [waveformData, setWaveformData] = createSignal<number[]>(silence());
  let mediaRecorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let analyser: AnalyserNode | null = null;
  let animFrame: number | null = null;
  let stream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let startedAt = 0;
  let disposed = false;

  // Stops the microphone, the analyser and the timer. No signal writes, so it is safe on unmount.
  const release = () => {
    if (timer) { clearInterval(timer); timer = null; }
    if (animFrame) { cancelAnimationFrame(animFrame); animFrame = null; }
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    mediaRecorder = null;
    analyser = null;
    void audioContext?.close().catch(() => {});
    audioContext = null;
    chunks = [];
  };

  const cleanup = () => {
    release();
    setDuration(0);
    setWaveformData(silence());
  };

  const startRecording = async () => {
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (disposed) { media.getTracks().forEach((track) => track.stop()); return; }
      stream = media;

      // Set up audio analyser for waveform
      const context = new AudioContext();
      audioContext = context;
      const source = context.createMediaStreamSource(media);
      const node = context.createAnalyser();
      node.fftSize = 64;
      source.connect(node);
      analyser = node;

      // Opus is what voice notes are made of: Ogg where the browser writes it (Firefox), WebM
      // otherwise (Chromium; repacked into Ogg before sending). Safari falls back to its own format.
      const mimeType = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm']
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
      mediaRecorder = recorder;
      chunks = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || '' });
        const seconds = (Date.now() - startedAt) / 1000;
        cleanup();
        // A tap on the mic is not a message: under half a second nothing is sent.
        if (seconds < 0.5 || blob.size < 1024) {
          props.onCancel();
          return;
        }
        props.onRecordingComplete(blob, seconds);
      };

      recorder.start(100); // Collect data every 100ms

      // Start timer
      const startTime = Date.now();
      startedAt = startTime;
      timer = setInterval(() => {
        setDuration(Math.floor((Date.now() - startTime) / 1000));
      }, 200);

      // Start waveform visualization
      const updateWaveform = () => {
        if (!analyser) return;
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(dataArray);

        const step = Math.floor(dataArray.length / BARS);
        const next: number[] = [];
        for (let i = 0; i < BARS; i++) {
          const idx = i * step;
          next.push(idx < dataArray.length ? dataArray[idx] / 255 : 0);
        }
        setWaveformData(next);
        animFrame = requestAnimationFrame(updateWaveform);
      };
      animFrame = requestAnimationFrame(updateWaveform);

      props.onStartRecording();
    } catch (err) {
      console.error('[VoiceRecorder] Failed to start recording:', err);
      cleanup();
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  };

  const cancelRecording = () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.onstop = null; // Prevent sending
      mediaRecorder.stop();
    }
    cleanup();
    props.onCancel();
  };

  // Handle Escape key
  createEffect(() => props.isRecording, (recording) => {
    if (!recording) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); cancelRecording(); }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  });

  // Unmount ends a recording without sending it.
  onCleanup(() => {
    disposed = true;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.onstop = null;
      mediaRecorder.stop();
    }
    release();
  });

  return (
    <Show when={props.isRecording} fallback={
      <button
        class="voice-record-btn"
        onClick={() => void startRecording()}
        title={t('voice_record')}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="8" y1="23" x2="16" y2="23" />
        </svg>
      </button>
    }>
      <div class="voice-recorder-active">
        <button
          class="voice-cancel-btn"
          onClick={cancelRecording}
          title={t('voice_cancel')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <div class="voice-recording-indicator">
          <span class="recording-dot" />
          <span class="recording-time">{formatTime(duration())}</span>
        </div>
        <div class="voice-waveform">
          {/* Bars stay in place; only their heights change each frame. */}
          <For each={waveformData()} keyed={false}>
            {(val) => (
              <div
                class="waveform-bar"
                style={{ 'height': `${Math.max(3, val() * 24)}px` }}
              />
            )}
          </For>
        </div>
        <button
          class="voice-send-btn"
          onClick={stopRecording}
          title={t('voice_send')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 2L11 13" />
            <path d="M22 2L15 22L11 13L2 9L22 2Z" />
          </svg>
        </button>
      </div>
    </Show>
  );
};
