import { createSignal, Show } from 'solid-js';
import { useCallStore } from '../../store/callStore';
import { useAccountsStore } from '../../store/accountsStore';
import { t } from '../../i18n';
import { avatarColor, HangUpIcon, MicOffIcon, MicOnIcon, useElapsed } from './callIcons';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name[0]?.toUpperCase() || '?';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function VideoCallScreen() {
  const calls = useCallStore();
  const accounts = useAccountsStore();
  const [isVideoEnabled, setIsVideoEnabled] = createSignal(true);
  const [isMinimized, setIsMinimized] = createSignal(false);
  const callDuration = useElapsed(() => calls.activeCall?.startTime);

  const toggleMute = () => { const id = accounts.activeAccountId; if (id) void useCallStore.getState().toggleMute(id); };
  const hangUp = () => { const id = accounts.activeAccountId; if (id) void useCallStore.getState().discardCall(id, 'hangup'); };

  return (
    <Show when={calls.activeCall}>
      {(call) => {
        const initials = () => getInitials(call().peerName);
        const color = () => avatarColor(call().peerName);
        return (
          <Show
            when={!isMinimized()}
            fallback={
              <div class="video-call-minimized" onClick={() => setIsMinimized(false)}>
                <div class="video-call-minimized-info">
                  <div class="video-call-minimized-avatar" style={{ 'background': color() }}>
                    {initials()}
                  </div>
                  <div class="video-call-minimized-details">
                    <span class="video-call-minimized-name">{call().peerName}</span>
                    <span class="video-call-minimized-duration">{formatDuration(callDuration())}</span>
                  </div>
                </div>
              </div>
            }
          >
            <div class="call-overlay video-call-screen">
              <div class="call-overlay-bg" />

              {/* Remote video or avatar fallback */}
              <div class="video-call-remote">
                <video
                  class="video-call-remote-video"
                  autoplay
                  playsinline
                  style={{ 'display': 'none' }}
                />
                <div class="video-call-remote-placeholder">
                  <div class="video-call-large-avatar" style={{ 'background': color() }}>
                    {initials()}
                  </div>
                </div>
              </div>

              {/* Local PiP video preview */}
              <div class="video-call-pip">
                <video
                  class="video-call-local-video"
                  autoplay
                  playsinline
                  muted
                  style={{ 'display': isVideoEnabled() ? 'block' : 'none' }}
                />
                <Show when={!isVideoEnabled()}>
                  <div class="video-call-pip-placeholder">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <line x1="1" y1="1" x2="23" y2="23" />
                      <path d="M21 21H3a2 2 0 01-2-2V8a2 2 0 012-2h3m2-2h8a2 2 0 012 2v1m4 4v5" />
                    </svg>
                  </div>
                </Show>
              </div>

              {/* Top bar */}
              <div class="video-call-top-bar">
                <div class="video-call-peer-name">{call().peerName}</div>
                <div class="video-call-duration">{formatDuration(callDuration())}</div>
              </div>

              {/* Bottom action buttons */}
              <div class="video-call-bottom-bar">
                <div class="call-action-group">
                  <button
                    class={`call-action-btn call-action-btn--toggle ${!isVideoEnabled() ? 'active' : ''}`}
                    onClick={() => setIsVideoEnabled(!isVideoEnabled())}
                    title={isVideoEnabled() ? t('call_video_off') : t('call_video_on')}
                  >
                    <Show
                      when={isVideoEnabled()}
                      fallback={
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M16 16v1a2 2 0 01-2 2H3a2 2 0 01-2-2V7a2 2 0 012-2h2m5.66 0H14a2 2 0 012 2v3.34l1 1L23 7v10" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      }
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polygon points="23 7 16 12 23 17 23 7" />
                        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                      </svg>
                    </Show>
                  </button>
                  <span class="call-action-label">{isVideoEnabled() ? t('call_video_on') : t('call_video_off')}</span>
                </div>

                <div class="call-action-group">
                  <button
                    class={`call-action-btn call-action-btn--toggle ${calls.isMuted ? 'active' : ''}`}
                    onClick={toggleMute}
                    title={calls.isMuted ? t('call_unmute') : t('call_mute')}
                  >
                    <Show when={calls.isMuted} fallback={<MicOnIcon />}><MicOffIcon /></Show>
                  </button>
                  <span class="call-action-label">{calls.isMuted ? t('call_unmute') : t('call_mute')}</span>
                </div>

                <div class="call-action-group">
                  <button
                    class="call-action-btn call-action-btn--hangup"
                    onClick={hangUp}
                    title={t('call_hang_up')}
                  >
                    <HangUpIcon />
                  </button>
                  <span class="call-action-label">{t('call_hang_up')}</span>
                </div>

                <div class="call-action-group">
                  <button
                    class="call-action-btn call-action-btn--toggle"
                    onClick={() => setIsMinimized(true)}
                    title={t('call_minimize')}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="4 14 10 14 10 20" />
                      <polyline points="20 10 14 10 14 4" />
                      <line x1="14" y1="10" x2="21" y2="3" />
                      <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                  </button>
                  <span class="call-action-label">{t('call_minimize')}</span>
                </div>
              </div>
            </div>
          </Show>
        );
      }}
    </Show>
  );
}
