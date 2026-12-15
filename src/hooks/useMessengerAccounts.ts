import { useCallback, useEffect, useState } from 'react';
import { messengerApi, type EmailAccount, type WhatsAppAccount, type WhatsAppKind } from '../services/messengerApi';

export interface MessengerAccountRef {
  provider: 'whatsapp' | 'email';
  account_id: string;
  label: string;
  kind?: WhatsAppKind;
}

/** WhatsApp and email accounts of the connected engine. A provider that is off or unreachable counts as empty. */
export function useMessengerAccounts() {
  const [accounts, setAccounts] = useState<MessengerAccountRef[] | null>(null);

  const reload = useCallback(async () => {
    const [wa, mail] = await Promise.all([
      messengerApi<WhatsAppAccount[]>('GET', '/whatsapp/accounts').catch(() => [] as WhatsAppAccount[]),
      messengerApi<EmailAccount[]>('GET', '/email/accounts').catch(() => [] as EmailAccount[]),
    ]);
    setAccounts([
      ...wa.map((a): MessengerAccountRef => ({ provider: 'whatsapp', account_id: a.account_id, label: a.label, kind: a.kind })),
      ...mail.map((a): MessengerAccountRef => ({ provider: 'email', account_id: a.account_id, label: a.email })),
    ]);
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  return { accounts, reload };
}
