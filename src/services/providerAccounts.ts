import { useAccountsStore } from '../store/accountsStore';
import { messengerApi, type DiscordAccount, type EmailAccount, type WhatsAppAccount } from './messengerApi';

/** One provider's accounts; `ok` is false when the provider is off or the engine is unreachable. */
const load = <T,>(path: string) =>
  messengerApi<T[]>('GET', path).then((list) => ({ ok: true, list }), () => ({ ok: false, list: [] as T[] }));

/** Put the engine's WhatsApp, email and Discord accounts next to the Telegram ones. A provider that is off or unreachable counts as having none. */
export async function refreshProviderAccounts(): Promise<void> {
  const [whatsapp, email, discord] = await Promise.all([
    load<WhatsAppAccount>('/whatsapp/accounts'),
    load<EmailAccount>('/email/accounts'),
    load<DiscordAccount>('/discord/accounts'),
  ]);
  // All unreachable (no server yet, engine down): keep what we have instead of wiping the list.
  if (!whatsapp.ok && !email.ok && !discord.ok) return;
  useAccountsStore.getState().syncProviderAccounts([
    ...whatsapp.list.map((a) => ({ id: a.account_id, provider: 'whatsapp' as const, label: a.label })),
    ...email.list.map((a) => ({ id: a.account_id, provider: 'email' as const, label: a.email })),
    ...discord.list.map((a) => ({ id: a.account_id, provider: 'discord' as const, label: a.bot_name })),
  ]);
}
