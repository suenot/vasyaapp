// Agent commands become addresses: the page shows them through the same path as a link or back/forward.
import type { OpenCommand } from './client';
import { routePath } from '../utils/route';
import { providerChatNumber } from '../transport/providers';

export interface CommandAccount {
  id: string;
  kind?: string;
}

/** The address a command names, or null when it names no account of this app (or a provider chat on Telegram). */
export function commandPath(cmd: OpenCommand, accounts: readonly CommandAccount[], activeAccountId: string | null): string | null {
  const accountId = cmd.accountId ?? activeAccountId;
  const account = accounts.find((a) => a.id === accountId);
  if (!account) return null;
  const isProvider = account.kind !== undefined && account.kind !== 'telegram';
  let chatId = cmd.chatId;
  if (cmd.providerChatId !== undefined) {
    if (!isProvider) return null;
    chatId = providerChatNumber(account.id, cmd.providerChatId);
  }
  return routePath({ accountId: account.id, chatId, topicId: chatId === undefined ? undefined : cmd.topicId });
}

/** Shows what a command names; false when it names nothing this app has. */
export function showCommand(cmd: OpenCommand, accounts: readonly CommandAccount[], activeAccountId: string | null): boolean {
  const path = commandPath(cmd, accounts, activeAccountId);
  if (!path) return false;
  if (path !== location.pathname) {
    history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  return true;
}
