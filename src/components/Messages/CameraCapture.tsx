import { createEffect, createSignal, Match, onCleanup, Show, Switch } from 'solid-js';
import { t } from '../../i18n';
import './CameraCapture.css';

interface CameraCaptureProps {
  isOpen: boolean;
  onCapture: (file: File) => void;
  onClose: () => void;
}

export const CameraCapture = (props: CameraCaptureProps) => {
  let video: HTMLVideoElement | undefined;
  let stream: MediaStream | null = null;
  const [capturedImage, setCapturedImage] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
  };

  const startCamera = async () => {
    setError(null);
    setCapturedImage(null);
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      // Closed while the permission prompt was up: release the camera at once.
      if (!props.isOpen) { next.getTracks().forEach((track) => track.stop()); return; }
      stream = next;
      if (video) video.srcObject = next;
    } catch {
      setError(t('camera_error'));
    }
  };

  createEffect(() => props.isOpen, (open) => {
    if (open) {
      void startCamera();
    } else {
      stopCamera();
      setCapturedImage(null);
      setError(null);
    }
    return () => stopCamera();
  });

  createEffect(() => props.isOpen, (open) => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); props.onClose(); }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  });
  onCleanup(stopCamera);

  const takePhoto = () => {
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    setCapturedImage(canvas.toDataURL('image/jpeg', 0.9));
    stopCamera();
  };

  const retake = () => {
    setCapturedImage(null);
    void startCamera();
  };

  const usePhoto = () => {
    const image = capturedImage();
    if (!image) return;
    // Convert data URL to File
    fetch(image)
      .then((res) => res.blob())
      .then((blob) => {
        const file = new File([blob], `camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
        props.onCapture(file);
        props.onClose();
      });
  };

  return (
    <Show when={props.isOpen}>
      <div class="camera-overlay">
        <div class="camera-container">
          <div class="camera-header">
            <button class="camera-close-btn" onClick={() => props.onClose()} title={t('camera_close')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div class="camera-viewport">
            <Switch fallback={
              <video
                ref={(el) => { video = el; if (stream) el.srcObject = stream; }}
                autoplay
                playsinline
                muted
                class="camera-video"
              />
            }>
              <Match when={error()}><div class="camera-error">{error()}</div></Match>
              <Match when={capturedImage()}>
                {(src) => <img src={src()} alt={t('media_photo')} class="camera-preview-img" />}
              </Match>
            </Switch>
          </div>
          <div class="camera-controls">
            <Switch>
              <Match when={capturedImage()}>
                <button class="camera-btn camera-btn-secondary" onClick={retake}>
                  {t('camera_retake')}
                </button>
                <button class="camera-btn camera-btn-primary" onClick={usePhoto}>
                  {t('camera_use')}
                </button>
              </Match>
              <Match when={!error()}>
                <button class="camera-shutter-btn" onClick={takePhoto} title={t('camera_capture')}>
                  <span class="shutter-inner" />
                </button>
              </Match>
            </Switch>
          </div>
        </div>
      </div>
    </Show>
  );
};
