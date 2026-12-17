import { createEffect, For, Show } from 'solid-js';
import { useGroupCallStore, GroupCallParticipant } from '../../store/groupCallStore';
import { t } from '../../i18n';
import { avatarColor, HangUpIcon, MicOffIcon, MicOnIcon } from './callIcons';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name[0]?.toUpperCase() || '?';
}

function ParticipantCard(props: { participant: GroupCallParticipant }) {
  const name = () => props.participant.name || `User ${props.participant.userId}`;

  return (
    <div class={`group-call-participant ${props.participant.isSpeaking ? 'group-call-participant--speaking' : ''}`}>
      <div class="group-call-participant-avatar-wrap">
        <div
          class="group-call-participant-avatar"
          style={{ 'background': avatarColor(props.participant.userId) }}
        >
          {getInitials(name())}
        </div>
        <Show when={props.participant.isSpeaking}>
          <div class="group-call-speaking-ring" />
        </Show>
      </div>
      <div class="group-call-participant-name">
        {name()}
        <Show when={props.participant.isSelf}>
          <span class="group-call-participant-self"> ({t('call_muted').split(' ')[0]})</span>
        </Show>
      </div>
      <div class="group-call-participant-status">
        <Show
          when={props.participant.isMuted}
          fallback={
            <Show when={props.participant.isSpeaking}>
              <span class="group-call-speaking-text">{t('group_call_speaking')}</span>
            </Show>
          }
        >
          <svg class="group-call-muted-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="1" y1="1" x2="23" y2="23" />
            <path d="M9 9v3a3 3 0 005.12 2.12M15 9.34V4a3 3 0 00-5.94-.6" />
            <path d="M17 16.95A7 7 0 015 12v-2m14 0v2c0 .67-.1 1.32-.27 1.93" />
          </svg>
        </Show>
        <Show when={(props.participant.raiseHandRating ?? 0) > 0}>
          <span class="group-call-raise-hand" title={t('group_call_raise_hand')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fdcb6e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 11V6a2 2 0 00-4 0v1" />
              <path d="M14 10V4a2 2 0 00-4 0v6" />
              <path d="M10 10.5V6a2 2 0 00-4 0v8" />
              <path d="M18 8a2 2 0 014 0v6a8 8 0 01-8 8H9a8 8 0 01-5.66-2.34" />
            </svg>
          </span>
        </Show>
      </div>
    </div>
  );
}

export function GroupCallScreen(props: { accountId: string }) {
  const group = useGroupCallStore();

  // Periodically refresh participants while the call is active.
  createEffect(
    () => ({ active: group.activeGroupCall?.state === 'active', callId: group.activeGroupCall?.callId, accountId: props.accountId }),
    ({ active, accountId }) => {
      if (!active) return;
      const load = () => { void useGroupCallStore.getState().loadParticipants(accountId); };
      load();
      const interval = setInterval(load, 5000);
      return () => clearInterval(interval);
    },
  );

  return (
    <Show when={group.activeGroupCall}>
      {(call) => (
        <div class="call-overlay group-call-screen">
          <div class="call-overlay-bg" />
          <div class="group-call-content">
            {/* Header */}
            <div class="group-call-header">
              <div class="group-call-title">{call().title || t('group_call')}</div>
              <div class="group-call-count">
                {t('group_call_participants')}: {call().participantsCount}
              </div>
            </div>

            {/* Participant grid */}
            <div class="group-call-grid">
              <For each={group.participants} keyed={(p) => p.userId}>
                {(p) => <ParticipantCard participant={p()} />}
              </For>
              <Show when={group.participants.length === 0}>
                <div class="group-call-empty">
                  {t('group_call_participants')}: 0
                </div>
              </Show>
            </div>

            {/* Bottom bar */}
            <div class="group-call-bottom-bar">
              <div class="call-action-group">
                <button
                  class={`call-action-btn call-action-btn--toggle ${group.isMuted ? 'active' : ''}`}
                  onClick={() => useGroupCallStore.getState().toggleMute(props.accountId)}
                  title={group.isMuted ? t('call_unmute') : t('call_mute')}
                >
                  <Show when={group.isMuted} fallback={<MicOnIcon />}><MicOffIcon /></Show>
                </button>
                <span class="call-action-label">{group.isMuted ? t('call_unmute') : t('call_mute')}</span>
              </div>

              <div class="call-action-group">
                <button
                  class="call-action-btn call-action-btn--hangup"
                  onClick={() => useGroupCallStore.getState().leaveGroupCall(props.accountId)}
                  title={t('group_call_leave')}
                >
                  <HangUpIcon />
                </button>
                <span class="call-action-label">{t('group_call_leave')}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
