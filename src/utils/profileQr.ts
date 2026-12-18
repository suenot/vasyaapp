/** Links that "My QR code" turns into a QR code, one per kind of account. */

/** Telegram: the username link works for everyone; the phone link only if the user's privacy settings allow finding them by phone. */
export function telegramQrLink(username?: string | null, phone?: string | null): string | null {
  if (username) return `https://t.me/${username}`;
  const digits = (phone || '').replace(/\D/g, '');
  return digits ? `https://t.me/+${digits}` : null;
}

/** WhatsApp: wa.me opens a chat with the number on any phone (the number goes without "+" or spaces). */
export function whatsappQrLink(phone?: string | null): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}
