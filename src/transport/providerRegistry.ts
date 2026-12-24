// Which account ids belong to a non-Telegram messenger. It imports only the network table, so the
// accounts store can fill it and the transport can read it without an import cycle.
import { AUTOMATION_NETWORKS, isAutomationKind, type AutomationKind } from './automationNetworks';

export type ProviderKind = 'whatsapp' | 'email' | 'discord' | AutomationKind;

export const isProviderKind = (kind: unknown): kind is ProviderKind =>
  kind === 'whatsapp' || kind === 'email' || kind === 'discord' || isAutomationKind(kind);

export interface ProviderAccountRef {
  id: string;
  provider: ProviderKind;
}

const registry = new Map<string, ProviderKind>();

export function setProviderAccounts(list: ProviderAccountRef[]): void {
  registry.clear();
  for (const account of list) registry.set(account.id, account.provider);
}

export function providerOf(accountId: unknown): ProviderKind | undefined {
  return typeof accountId === 'string' ? registry.get(accountId) : undefined;
}

/** The name of the network an account reaches through an automation service; undefined for any other account. */
export function automationNetworkOf(accountId: unknown): string | undefined {
  const kind = providerOf(accountId);
  return isAutomationKind(kind) ? AUTOMATION_NETWORKS[kind].name : undefined;
}
