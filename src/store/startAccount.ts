/**
 * The account the app opens with. With accounts present the app never starts on the
 * add-account screen: an add that was left unfinished (a reload, a closed window) falls
 * back to the account that was open before it, else to the first account.
 */
export function startAccountId(accountIds: string[], activeId: string | null, previousId: string | null): string | null {
  if (activeId && accountIds.includes(activeId)) return activeId;
  if (previousId && accountIds.includes(previousId)) return previousId;
  return accountIds[0] ?? null;
}
