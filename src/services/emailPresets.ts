/** Mail servers of well-known providers, picked from the domain of the address. */
export type EmailNote = 'app_password' | 'enable_imap' | 'microsoft_oauth' | 'proton_bridge';
export interface EmailPreset { imap: string; imapPort: number; smtp: string; smtpPort: number; notes?: EmailNote[] }

const g = (imap: string, smtp: string, notes?: EmailNote[], smtpPort = 465): EmailPreset => ({ imap, imapPort: 993, smtp, smtpPort, notes });

const GMAIL = g('imap.gmail.com', 'smtp.gmail.com', ['app_password']);
const MICROSOFT = g('outlook.office365.com', 'smtp-mail.outlook.com', ['microsoft_oauth'], 587);
const YAHOO = g('imap.mail.yahoo.com', 'smtp.mail.yahoo.com', ['app_password']);
const ICLOUD = g('imap.mail.me.com', 'smtp.mail.me.com', ['app_password'], 587);
const YANDEX = g('imap.yandex.com', 'smtp.yandex.com', ['app_password', 'enable_imap']);
const MAILRU = g('imap.mail.ru', 'smtp.mail.ru', ['app_password', 'enable_imap']);
const GMX = g('imap.gmx.net', 'mail.gmx.net', ['enable_imap']);
const PROTON: EmailPreset = { imap: '127.0.0.1', imapPort: 1143, smtp: '127.0.0.1', smtpPort: 1025, notes: ['proton_bridge'] };

const EXACT: Record<string, EmailPreset> = {
  'gmail.com': GMAIL, 'googlemail.com': GMAIL,
  'outlook.com': MICROSOFT, 'hotmail.com': MICROSOFT, 'live.com': MICROSOFT, 'msn.com': MICROSOFT, 'outlook.de': MICROSOFT,
  'ymail.com': YAHOO, 'rocketmail.com': YAHOO,
  'icloud.com': ICLOUD, 'me.com': ICLOUD, 'mac.com': ICLOUD,
  'yandex.ru': YANDEX, 'yandex.com': YANDEX, 'yandex.by': YANDEX, 'yandex.kz': YANDEX, 'yandex.ua': YANDEX, 'ya.ru': YANDEX,
  'mail.ru': MAILRU, 'inbox.ru': MAILRU, 'list.ru': MAILRU, 'bk.ru': MAILRU,
  'gmx.com': GMX, 'gmx.net': GMX, 'gmx.de': GMX, 'gmx.at': GMX, 'gmx.ch': GMX,
  'proton.me': PROTON, 'protonmail.com': PROTON, 'pm.me': PROTON, 'protonmail.ch': PROTON,
  'fastmail.com': g('imap.fastmail.com', 'smtp.fastmail.com', ['app_password']), 'fastmail.fm': g('imap.fastmail.com', 'smtp.fastmail.com', ['app_password']),
  'zoho.com': g('imap.zoho.com', 'smtp.zoho.com', ['app_password', 'enable_imap']),
  'zohomail.eu': g('imap.zoho.eu', 'smtp.zoho.eu', ['app_password', 'enable_imap']),
  'aol.com': g('imap.aol.com', 'smtp.aol.com', ['app_password']),
  'mailbox.org': g('imap.mailbox.org', 'smtp.mailbox.org'),
  'posteo.de': g('posteo.de', 'posteo.de'), 'posteo.net': g('posteo.de', 'posteo.de'),
  'web.de': g('imap.web.de', 'smtp.web.de', ['enable_imap'], 587),
  'rambler.ru': g('imap.rambler.ru', 'smtp.rambler.ru', ['enable_imap']),
  'ukr.net': g('imap.ukr.net', 'smtp.ukr.net', ['enable_imap']),
  'seznam.cz': g('imap.seznam.cz', 'smtp.seznam.cz'),
  'wp.pl': g('imap.wp.pl', 'smtp.wp.pl'),
};

/** The preset for an address (or a bare domain), or null when the provider is not in the list. */
export function emailPresetFor(address: string): EmailPreset | null {
  const domain = (address.includes('@') ? address.split('@').pop() ?? '' : address).trim().toLowerCase();
  if (!domain) return null;
  if (EXACT[domain]) return EXACT[domain];
  // yahoo.co.uk, yahoo.de, yahoo.fr ...
  if (/^yahoo\.[a-z.]+$/.test(domain)) return YAHOO;
  return null;
}
