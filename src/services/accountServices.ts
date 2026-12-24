import type { TranslationKey } from '../i18n/locales/en';
import { AUTOMATION_KINDS, AUTOMATION_NETWORKS, isPublicKind, type AutomationKind } from '../transport/automationNetworks';
import type { ProviderKind } from '../transport/providerRegistry';

/** Every network an account can belong to. A new network adds its kind to ProviderKind and one entry to CATALOG; one read through an automation service only adds itself to AUTOMATION_NETWORKS. */
export type ServiceKind = 'telegram' | ProviderKind;

interface Service {
  /** Brand name, shown as is; absent when the name is a common word that is translated (nameKey). */
  name?: string;
  nameKey?: TranslationKey;
  /** One line under the name in the add-account picker. */
  hintKey: TranslationKey;
  /** The button that takes the account off this device, and the question asked before it ({name} is the account, {network} the service). */
  removeKey: TranslationKey;
  removeConfirmKey: TranslationKey;
}

const AUTOMATION = Object.fromEntries(AUTOMATION_KINDS.map((kind) => [kind, {
  name: AUTOMATION_NETWORKS[kind].name,
  hintKey: isPublicKind(kind) ? 'public_comments' : 'automation_hint',
  removeKey: 'messengers_remove',
  removeConfirmKey: 'automation_remove_confirm',
}])) as Record<AutomationKind, Service>;

const CATALOG: Record<ServiceKind, Service> = {
  telegram: { name: 'Telegram', hintKey: 'add_account_telegram_hint', removeKey: 'log_out', removeConfirmKey: 'accounts_logout_confirm' },
  whatsapp: { name: 'WhatsApp', hintKey: 'add_account_whatsapp_hint', removeKey: 'messengers_remove', removeConfirmKey: 'messengers_remove_confirm' },
  email: { nameKey: 'messengers_email_title', hintKey: 'add_account_email_hint', removeKey: 'messengers_remove', removeConfirmKey: 'messengers_email_remove_confirm' },
  discord: { name: 'Discord', hintKey: 'add_account_discord_hint', removeKey: 'messengers_remove', removeConfirmKey: 'messengers_discord_remove_confirm' },
  ...AUTOMATION,
};

/** Networks in display order, for the add-account picker and Settings > Accounts. */
export const SERVICES = Object.keys(CATALOG) as ServiceKind[];

/** Accounts saved before other networks existed have no kind: they are Telegram. */
export const serviceOf = (account: { kind?: ServiceKind }): ServiceKind => account.kind ?? 'telegram';

export const serviceInfo = (kind: ServiceKind): Readonly<Service> => CATALOG[kind];

export const serviceName = (kind: ServiceKind, t: (key: TranslationKey) => string): string => {
  const service = CATALOG[kind];
  return service.nameKey ? t(service.nameKey) : service.name ?? kind;
};

/** The question asked before the account is taken off this device. */
export const removeQuestion = (kind: ServiceKind, account: string, t: (key: TranslationKey, params?: Record<string, string>) => string): string =>
  t(CATALOG[kind].removeConfirmKey, { name: account, network: CATALOG[kind].name ?? '' });
