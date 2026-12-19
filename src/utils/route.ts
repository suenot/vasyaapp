// The web address names the open account, chat and forum topic: /a/<account>/c/<chat>/t/<topic>,
// or one of the agent's pages: /p/<page>.
// Reload, back and forward, and a copied link open the same place. Account ids are opaque server
// ids (UUIDs), never phone numbers.

export interface Route {
  accountId?: string;
  chatId?: number;
  topicId?: number;
  /** An agent page shown instead of the chats. */
  pageId?: string;
}

const ACCOUNT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const NUMBER_ID = /^-?\d{1,19}$/;
const PAGE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

const numberId = (part: string | undefined): number | undefined => {
  if (!part || !NUMBER_ID.test(part)) return undefined;
  const id = Number(part);
  return Number.isSafeInteger(id) ? id : undefined;
};

export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'p') return parts[1] && PAGE_ID.test(parts[1]) ? { pageId: parts[1] } : {};
  if (parts[0] !== 'a' || !parts[1] || !ACCOUNT_ID.test(parts[1])) return {};
  const route: Route = { accountId: parts[1] };
  const chatId = parts[2] === 'c' ? numberId(parts[3]) : undefined;
  if (chatId === undefined) return route;
  route.chatId = chatId;
  const topicId = parts[4] === 't' ? numberId(parts[5]) : undefined;
  if (topicId !== undefined) route.topicId = topicId;
  return route;
}

export function routePath(route: Route): string {
  if (route.pageId) return `/p/${route.pageId}`;
  if (!route.accountId) return '/';
  let path = `/a/${route.accountId}`;
  if (route.chatId === undefined) return path;
  path += `/c/${route.chatId}`;
  if (route.topicId !== undefined) path += `/t/${route.topicId}`;
  return path;
}
