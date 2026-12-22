// Which account ids belong to a non-Telegram messenger. A leaf module (no imports) so the
// accounts store can fill it and the transport can read it without an import cycle.

export type ProviderKind = 'whatsapp' | 'email' | 'discord' | 'linkedin';

export const isProviderKind = (kind: unknown): kind is ProviderKind =>
  kind === 'whatsapp' || kind === 'email' || kind === 'discord' || kind === 'linkedin';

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
