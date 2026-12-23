import type { UserInfo } from '../types/telegram';

/** One Telegram account in the server's `GET /accounts`; who it is comes from vasya-server 0.10.0 on, once connected. */
export interface ServerAccount {
  accountId: string;
  phone: string;
  connected: boolean;
  userId?: number;
  firstName?: string;
  lastName?: string;
  username?: string;
}

/** The accounts worth showing: signed in and known by name. Unfinished and signed-out ones stay out. */
export function telegramAccountsToShow(list: readonly ServerAccount[]): { id: string; userInfo: UserInfo }[] {
  return list.flatMap((a) => (a.connected && a.userId
    ? [{
        id: a.accountId,
        userInfo: {
          id: a.userId,
          first_name: a.firstName || a.username || a.phone,
          last_name: a.lastName,
          username: a.username,
          phone: a.phone,
        },
      }]
    : []));
}
