// The agent's pages: the list vasya-agent reports and the page on screen. Shared by the rail and the layout.
import { createSignal } from 'solid-js';
import type { AgentPage } from './client';

const [pages, setPages] = createSignal<AgentPage[]>([]);
const [activePageId, setActivePageId] = createSignal<string | null>(null);

export { pages, setPages, activePageId, setActivePageId };

/** Pages share the rail with accounts: their rail id can never be an account id. */
export const PAGE_PREFIX = 'page:';
export const pageRailId = (id: string) => PAGE_PREFIX + id;
export const isPageRailId = (id: string) => id.startsWith(PAGE_PREFIX);
export const pageIdOf = (railId: string) => railId.slice(PAGE_PREFIX.length);

export const pageById = (id: string | null | undefined) => (id ? pages().find((p) => p.id === id) : undefined);
