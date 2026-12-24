import type { TranslationKey } from '../i18n/locales/en';
import { AUTOMATION_NETWORKS, type AutomationKind } from '../transport/automationNetworks';
import type { AutomationAccount, AutomationStatus } from './messengerApi';

/** The first sign-in of the account was finished: it has a name and can be opened. */
export const signedInOnce = (account: AutomationAccount): boolean => account.name !== '' || account.handle !== '';

/** The account waits for the person or the browser; its status changes by itself soon. */
export const isPending = (account: AutomationAccount): boolean => account.status === 'signing_in' || account.status === 'starting';

/** The account works again only after the person signs in. */
export const needsSignIn = (account: AutomationAccount): boolean => account.status === 'signed_out' || account.status === 'error';

const STATUS: Record<AutomationStatus, TranslationKey> = {
  signing_in: 'automation_signing_in',
  starting: 'server_connecting',
  ready: 'messengers_connected',
  signed_out: 'automation_signed_out',
  error: 'discord_status_off',
};
export const automationStatusKey = (status: AutomationStatus): TranslationKey => STATUS[status] ?? 'discord_status_off';

export const accountsPath = (kind: AutomationKind): string => '/' + kind + '/accounts';

/** Where to ask for a sign-in window: an account that never signed in is not stored yet, so it starts anew. */
export const signInPath = (kind: AutomationKind, account: AutomationAccount): string =>
  signedInOnce(account) ? accountsPath(kind) + '/' + encodeURIComponent(account.account_id) + '/login' : accountsPath(kind);

/** The values for the placeholders in the shared strings. */
export const automationParams = (kind: AutomationKind) => ({ network: AUTOMATION_NETWORKS[kind].name, service: kind + '-automation' });
