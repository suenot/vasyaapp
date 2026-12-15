import { useAccountsStore } from '../store/accountsStore';
import { messengerApi, type EmailAccount, type WhatsAppAccount } from './messengerApi';

/** Put the engine's WhatsApp and email accounts next to the Telegram ones. A provider that is off or unreachable counts as having none. */
export async function refreshProviderAccounts(): Promise<void> {
  const [whatsapp, email] = await Promise.all([
    messengerApi<WhatsAppAccount[]>('GET', '/whatsapp/accounts').then((list) => ({ ok: true, list }), () => ({ ok: false, list: [] as WhatsAppAccount[] })),
    messengerApi<EmailAccount[]>('GET', '/email/accounts').then((list) => ({ ok: true, list }), () => ({ ok: false, list: [] as EmailAccount[] })),
  ]);
  // Both unreachable (no server yet, engine down): keep what we have instead of wiping the list.
  if (!whatsapp.ok && !email.ok) return;
  useAccountsStore.getState().syncProviderAccounts([
    ...whatsapp.list.map((a) => ({ id: a.account_id, provider: 'whatsapp' as const, label: a.label })),
    ...email.list.map((a) => ({ id: a.account_id, provider: 'email' as const, label: a.email })),
  ]);
}
