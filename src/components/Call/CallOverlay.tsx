import { Match, Show, Switch } from 'solid-js';
import { Portal } from '@solidjs/web';
import { useCallStore } from '../../store/callStore';
import { useGroupCallStore } from '../../store/groupCallStore';
import { useAccountsStore } from '../../store/accountsStore';
import { IncomingCallDialog } from './IncomingCallDialog';
import { OutgoingCallScreen } from './OutgoingCallScreen';
import { InCallScreen } from './InCallScreen';
import { VideoCallScreen } from './VideoCallScreen';
import { GroupCallScreen } from './GroupCallScreen';
import './CallOverlay.css';

type Screen = 'group' | 'incoming' | 'outgoing' | 'video' | 'audio' | null;

export function CallOverlay() {
  const calls = useCallStore();
  const groupCalls = useGroupCallStore();
  const accounts = useAccountsStore();

  const screen = (): Screen => {
    if (groupCalls.activeGroupCall && accounts.activeAccountId) return 'group';
    if (calls.incomingCall) return 'incoming';
    const call = calls.activeCall;
    if (!call) return null;
    if (call.state === 'requesting' || call.state === 'waiting' || call.state === 'ringing') return 'outgoing';
    if (call.state === 'accepted' || call.state === 'active') return call.isVideo ? 'video' : 'audio';
    return null;
  };

  return (
    <Show when={screen()}>
      <Portal>
        <Switch>
          <Match when={screen() === 'group' && accounts.activeAccountId}>
            {(accountId) => <GroupCallScreen accountId={accountId()} />}
          </Match>
          <Match when={screen() === 'incoming'}><IncomingCallDialog /></Match>
          <Match when={screen() === 'outgoing'}><OutgoingCallScreen /></Match>
          <Match when={screen() === 'video'}><VideoCallScreen /></Match>
          <Match when={screen() === 'audio'}><InCallScreen /></Match>
        </Switch>
      </Portal>
    </Show>
  );
}
