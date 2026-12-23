// The rail and the Telegram accounts of a remote server, the same in every browser that opens it.
import { getTransportMode, isServerConfigured, subscribe } from '../transport';
import { STREAM_OPEN } from '../transport/http';
import { useAccountsStore } from '../store/accountsStore';
import { useRailStore } from '../store/railStore';
import { createRailSync, type ServerRail } from '../store/railSync';
import { messengerApi } from './messengerApi';
import { telegramAccountsToShow, type ServerAccount } from './serverAccounts';

/** Adds the server's signed-in Telegram accounts this browser does not know yet. */
async function mirrorTelegramAccounts(): Promise<void> {
  try {
    const list = await messengerApi<ServerAccount[]>('GET', '/accounts');
    useAccountsStore.getState().addServerAccounts(telegramAccountsToShow(list));
  } catch (err) {
    console.warn('[accounts] could not read the server\'s accounts:', err);
  }
}

/** Follows the server until the returned function is called. Without a remote server the rail stays on this device. */
export function startServerRail(): () => void {
  if (getTransportMode() !== 'remote' || !isServerConfigured()) return () => {};
  const rail = useRailStore.getState();
  rail.setReady(false);
  const sync = createRailSync({
    fetch: () => messengerApi<ServerRail>('GET', '/ui/rail'),
    save: (content) => messengerApi<ServerRail>('PUT', '/ui/rail', content),
    read: () => {
      const { layout, pageHints } = useRailStore.getState();
      return { layout, pageHints };
    },
    apply: ({ layout, pageHints }) => rail.applyServer(layout, pageHints),
    ready: () => rail.setReady(true),
    storage: localStorage,
  });
  rail.setOnChange((auto) => sync.changed(auto));

  let stopped = false;
  const offs: (() => void)[] = [];
  const listen = <T,>(event: string, handler: (payload: T) => void) =>
    void subscribe<T>(event, handler).then((off) => (stopped ? off() : offs.push(off)));
  listen<{ revision: number }>('rail:changed', (e) => sync.announced(e.revision));
  // Events sent while the stream was down are lost, so everything is read again when it opens.
  listen(STREAM_OPEN, () => {
    void sync.load();
    void mirrorTelegramAccounts();
  });
  void sync.load();
  void mirrorTelegramAccounts();

  return () => {
    stopped = true;
    sync.stop();
    rail.setOnChange(null);
    offs.forEach((off) => off());
  };
}
