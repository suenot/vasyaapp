import type { TranslationKey } from '../i18n/locales/en';
import type { LinkedInAccount, LinkedInStatus } from './messengerApi';

/** The first sign-in of the account was finished: it has a name and can be opened. */
export const signedInOnce = (account: LinkedInAccount): boolean => account.name !== '' || account.handle !== '';

/** The account waits for the person or the browser; its status changes by itself soon. */
export const isPending = (account: LinkedInAccount): boolean => account.status === 'signing_in' || account.status === 'starting';

/** The account works again only after the person signs in. */
export const needsSignIn = (account: LinkedInAccount): boolean => account.status === 'signed_out' || account.status === 'error';

const STATUS: Record<LinkedInStatus, TranslationKey> = {
  signing_in: 'linkedin_status_signing_in',
  starting: 'server_connecting',
  ready: 'messengers_connected',
  signed_out: 'linkedin_status_signed_out',
  error: 'discord_status_off',
};
export const linkedinStatusKey = (status: LinkedInStatus): TranslationKey => STATUS[status] ?? 'discord_status_off';

/** Where to ask for a sign-in window: an account that never signed in is not stored yet, so it starts anew. */
export const signInPath = (account: LinkedInAccount): string =>
  signedInOnce(account) ? '/linkedin/accounts/' + encodeURIComponent(account.account_id) + '/login' : '/linkedin/accounts';
