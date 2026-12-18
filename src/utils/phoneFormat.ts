// How a contact's phone number is shown: in full by default, masked when the viewer hides numbers.

/** The number as the owner reads it: a plus and the digits. Anything that is not a digit is dropped. */
export function displayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits ? '+' + digits : '';
}

/** The hidden form: every digit but the last two becomes a dot, so two contacts stay apart at a glance. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return '+' + '•'.repeat(Math.max(digits.length - 2, 0)) + digits.slice(-2);
}
