import { useAccountsStore } from '../store/accountsStore';
import { AUTOMATION_KINDS } from '../transport/automationNetworks';
import { accountsPath, signedInOnce } from './automation';
import { messengerApi, type DiscordAccount, type EmailAccount, type AutomationAccount, type WhatsAppAccount } from './messengerApi';

/** One provider's accounts; `ok` is false when the provider is off or the engine is unreachable. */
const load = <T,>(path: string) =>
  messengerApi<T[]>('GET', path).then((list) => ({ ok: true, list }), () => ({ ok: false, list: [] as T[] }));

/** Put the engine's WhatsApp, email, Discord, LinkedIn, X and Instagram accounts next to the Telegram ones. A provider that is off or unreachable counts as having none. */
export async function refreshProviderAccounts(): Promise<void> {
  const [whatsapp, email, discord, automation] = await Promise.all([
    load<WhatsAppAccount>('/whatsapp/accounts'),
    load<EmailAccount>('/email/accounts'),
    load<DiscordAccount>('/discord/accounts'),
    Promise.all(AUTOMATION_KINDS.map(async (kind) => ({ kind, ...(await load<AutomationAccount>(accountsPath(kind))) }))),
  ]);
  // All unreachable (no server yet, engine down): keep what we have instead of wiping the list.
  if (!whatsapp.ok && !email.ok && !discord.ok && !automation.some((network) => network.ok)) return;
  useAccountsStore.getState().syncProviderAccounts([
    ...whatsapp.list.map((a) => ({ id: a.account_id, provider: 'whatsapp' as const, label: a.label })),
    ...email.list.map((a) => ({ id: a.account_id, provider: 'email' as const, label: a.email })),
    ...discord.list.map((a) => ({ id: a.account_id, provider: 'discord' as const, label: a.bot_name })),
    // An account whose first sign-in is not finished has nothing to open yet.
    ...automation.flatMap(({ kind, list }) => list.filter(signedInOnce).map((a) => ({ id: a.account_id, provider: kind, label: a.name || a.handle }))),
  ]);
}
