import { createSignal, For, Show } from 'solid-js';
import { useCallStore } from '../../store/callStore';
import { useAccountsStore } from '../../store/accountsStore';
import { t } from '../../i18n';
import { avatarColor, HangUpIcon, MicOffIcon, MicOnIcon, useElapsed } from './callIcons';

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('');
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function InCallScreen() {
  const calls = useCallStore();
  const accounts = useAccountsStore();
  const [isSpeaker, setIsSpeaker] = createSignal(false);
  const elapsed = useElapsed(() => calls.activeCall?.startTime);

  const toggleMute = () => { const id = accounts.activeAccountId; if (id) void useCallStore.getState().toggleMute(id); };
  const hangUp = () => { const id = accounts.activeAccountId; if (id) void useCallStore.getState().discardCall(id, 'hangup'); };

  return (
    <Show when={calls.activeCall}>
      {(call) => {
        const isConnecting = () => call().state === 'accepted' || call().state === 'requesting' || call().state === 'waiting';
        const statusText = () => isConnecting()
          ? t('call_connecting')
          : calls.isMuted
            ? t('call_muted')
            : formatDuration(elapsed());
        return (
          <div class="call-overlay">
            <div class="call-overlay-bg" />
            <div class="call-overlay-content">
              <div class="call-avatar" style={{ 'background': avatarColor(call().peerName) }}>
                {getInitials(call().peerName)}
              </div>

              <div class="call-peer-name">{call().peerName}</div>
              <div class="call-timer">{statusText()}</div>

              <Show when={call().state === 'active'}>
                <div class="call-indicators">
                  <div class="call-audio-level">
                    <div
                      class="call-audio-level-bar"
                      style={{ 'height': `${Math.min(calls.audioLevel * 100, 100)}%` }}
                    />
                  </div>
                  <div class="call-network-quality">
                    <For each={[1, 2, 3, 4, 5]}>
                      {(dot) => (
                        <span class={`call-network-dot ${dot <= calls.networkQuality ? 'call-network-dot--active' : ''}`} />
                      )}
                    </For>
                    <Show when={calls.networkQuality <= 2}>
                      <span class="call-poor-connection">{t('call_poor_connection')}</span>
                    </Show>
                  </div>
                </div>
              </Show>

              <div class="call-actions">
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
                    class={`call-action-btn call-action-btn--toggle ${isSpeaker() ? 'active' : ''}`}
                    onClick={() => setIsSpeaker(!isSpeaker())}
                    title={t('call_speaker')}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <Show when={isSpeaker()}>
                        <path d="M19.07 4.93a10 10 0 010 14.14" />
                      </Show>
                      <path d="M15.54 8.46a5 5 0 010 7.07" />
                    </svg>
                  </button>
                  <span class="call-action-label">{t('call_speaker')}</span>
                </div>
              </div>
            </div>
          </div>
        );
      }}
    </Show>
  );
}
