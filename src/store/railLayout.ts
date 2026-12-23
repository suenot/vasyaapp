// Where accounts sit in the left rail: their order and the folders that group them.
// Pure functions over a plain layout, so the rules can be tested without a DOM; railStore holds
// the layout and railSync keeps it on the server. Account ids the layout does not know yet go to the end; ids of
// accounts that are gone stay stored but are not shown, so a WhatsApp account that is still
// reconnecting keeps its place.

export const FOLDER_COLORS = ['blue', 'green', 'yellow', 'orange', 'red', 'pink', 'purple', 'gray'] as const;
export type FolderColor = (typeof FOLDER_COLORS)[number];

export interface RailFolder {
  id: string;
  /** Empty: the folder is labelled with the names of its accounts. */
  name: string;
  color: FolderColor;
  open: boolean;
  accounts: string[];
}

export type RailAccount = { kind: 'account'; id: string };
export type RailFolderEntry = { kind: 'folder' } & RailFolder;
export type RailEntry = RailAccount | RailFolderEntry;
export type RailLayout = RailEntry[];

/** What is being moved. */
export type RailItem = { kind: 'account' | 'folder'; id: string };

/** Where it lands. */
export type RailDrop =
  /** Next to an account (in a folder too: then into that folder) or a folder. */
  | { at: 'before' | 'after'; item: RailItem }
  /** At the end of a folder. */
  | { at: 'into'; folder: string }
  /** Onto a loose account: the two make a new folder. */
  | { at: 'merge'; account: string }
  /** After everything. */
  | { at: 'end' };

export const railKey = (item: RailItem) => (item.kind === 'account' ? 'a:' : 'f:') + item.id;

const MAX_NAME = 64;

/** A stored layout, checked: unknown shapes are dropped, an account appears once, empty folders go. */
export function parseLayout(raw: unknown): RailLayout {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const folders = new Set<string>();
  const out: RailLayout = [];
  for (const entry of raw as Record<string, unknown>[]) {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string') continue;
    if (entry.kind === 'account') {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push({ kind: 'account', id: entry.id });
    } else if (entry.kind === 'folder' && Array.isArray(entry.accounts) && !folders.has(entry.id)) {
      const accounts = (entry.accounts as unknown[]).filter((a): a is string => typeof a === 'string' && !seen.has(a));
      accounts.forEach((a) => seen.add(a));
      if (accounts.length === 0) continue;
      folders.add(entry.id);
      out.push({
        kind: 'folder',
        id: entry.id,
        name: typeof entry.name === 'string' ? entry.name.slice(0, MAX_NAME) : '',
        color: (FOLDER_COLORS as readonly unknown[]).includes(entry.color) ? (entry.color as FolderColor) : 'blue',
        open: entry.open === true,
        accounts,
      });
    }
  }
  return out;
}

const placedIds = (layout: RailLayout) => layout.flatMap((e) => (e.kind === 'account' ? [e.id] : e.accounts));

/** The layout with accounts it does not place yet added at the end, in the given order. */
export function withAccounts(layout: RailLayout, ids: string[]): RailLayout {
  const placed = new Set(placedIds(layout));
  const missing = ids.filter((id) => !placed.has(id));
  return missing.length === 0 ? layout : [...layout, ...missing.map((id): RailAccount => ({ kind: 'account', id }))];
}

/** What the rail shows: only signed-in accounts, no empty folders. Unchanged entries keep their identity. */
export function visibleRail(layout: RailLayout, ids: string[]): RailLayout {
  const known = new Set(ids);
  const out: RailLayout = [];
  for (const entry of withAccounts(layout, ids)) {
    if (entry.kind === 'account') {
      if (known.has(entry.id)) out.push(entry);
      continue;
    }
    const accounts = entry.accounts.filter((id) => known.has(id));
    if (accounts.length === entry.accounts.length) out.push(entry);
    else if (accounts.length > 0) out.push({ ...entry, accounts });
  }
  return out;
}

export function folderOf(layout: RailLayout, accountId: string): RailFolderEntry | undefined {
  return layout.find((e): e is RailFolderEntry => e.kind === 'folder' && e.accounts.includes(accountId));
}

const indexOf = (layout: RailLayout, item: RailItem) => layout.findIndex((e) => e.kind === item.kind && e.id === item.id);

/** Takes an account out of wherever it is; a folder left empty stays until tidy. */
function detach(layout: RailLayout, id: string): RailLayout {
  return layout.flatMap((e): RailEntry[] => {
    if (e.kind === 'account') return e.id === id ? [] : [e];
    return e.accounts.includes(id) ? [{ ...e, accounts: e.accounts.filter((a) => a !== id) }] : [e];
  });
}

const tidy = (layout: RailLayout) => layout.filter((e) => e.kind === 'account' || e.accounts.length > 0);

/** A colour no other folder has yet, so new folders tell apart at a glance. */
export function nextColor(layout: RailLayout): FolderColor {
  const used = new Set(layout.flatMap((e) => (e.kind === 'folder' ? [e.color] : [])));
  return FOLDER_COLORS.find((c) => !used.has(c)) ?? 'blue';
}

const replaceFolder = (layout: RailLayout, id: string, patch: (f: RailFolderEntry) => RailFolderEntry) =>
  layout.map((e) => (e.kind === 'folder' && e.id === id ? patch(e) : e));

/**
 * Moves an account or a folder. Returns the same layout object when nothing changes,
 * so a caller can skip saving. Folders do not nest: a folder dropped next to an account in
 * another folder lands next to that folder.
 */
export function applyDrop(layout: RailLayout, ids: string[], drag: RailItem, drop: RailDrop, newFolderId: string): RailLayout {
  const base = withAccounts(layout, ids);

  if (drag.kind === 'folder') {
    const from = indexOf(base, drag);
    if (from < 0) return layout;
    const folder = base[from];
    const rest = base.filter((_, i) => i !== from);
    if (drop.at === 'end') return from === base.length - 1 ? layout : [...rest, folder];
    if (drop.at !== 'before' && drop.at !== 'after') return layout;
    let target = drop.item;
    if (target.kind === 'account') {
      const host = folderOf(rest, target.id);
      if (host) target = { kind: 'folder', id: host.id };
    }
    if (target.kind === 'folder' && target.id === drag.id) return layout;
    const at = indexOf(rest, target);
    if (at < 0) return layout;
    const next = rest.slice();
    next.splice(drop.at === 'before' ? at : at + 1, 0, folder);
    return next.every((e, i) => e === base[i]) && base.length === next.length && base === layout ? layout : next;
  }

  const id = drag.id;
  if (!placedIds(base).includes(id)) return layout;
  if ((drop.at === 'before' || drop.at === 'after') && drop.item.kind === 'account' && drop.item.id === id) return layout;
  if (drop.at === 'merge' && drop.account === id) return layout;

  let next = detach(base, id);
  const loose: RailAccount = { kind: 'account', id };

  if (drop.at === 'end') {
    next = [...next, loose];
  } else if (drop.at === 'into') {
    if (!next.some((e) => e.kind === 'folder' && e.id === drop.folder)) return layout;
    next = replaceFolder(next, drop.folder, (f) => ({ ...f, accounts: [...f.accounts, id] }));
  } else if (drop.at === 'merge') {
    const host = folderOf(next, drop.account);
    if (host) {
      next = replaceFolder(next, host.id, (f) => {
        const accounts = f.accounts.slice();
        accounts.splice(accounts.indexOf(drop.account) + 1, 0, id);
        return { ...f, accounts };
      });
    } else {
      const at = indexOf(next, { kind: 'account', id: drop.account });
      if (at < 0) return layout;
      next = next.slice();
      next.splice(at, 1, { kind: 'folder', id: newFolderId, name: '', color: nextColor(next), open: false, accounts: [drop.account, id] });
    }
  } else {
    const target = drop.item;
    const host = target.kind === 'account' ? folderOf(next, target.id) : undefined;
    if (host) {
      next = replaceFolder(next, host.id, (f) => {
        const accounts = f.accounts.slice();
        const at = accounts.indexOf(target.id);
        accounts.splice(drop.at === 'before' ? at : at + 1, 0, id);
        return { ...f, accounts };
      });
    } else {
      const at = indexOf(next, target);
      if (at < 0) return layout;
      next = next.slice();
      next.splice(drop.at === 'before' ? at : at + 1, 0, loose);
    }
  }
  next = tidy(next);
  return sameLayout(next, base) && base === layout ? layout : next;
}

function sameLayout(a: RailLayout, b: RailLayout): boolean {
  return a.length === b.length && a.every((e, i) => {
    const o = b[i];
    if (e.kind !== o.kind || e.id !== o.id) return false;
    return e.kind === 'account' || (o.kind === 'folder' && e.accounts.join('\n') === o.accounts.join('\n'));
  });
}

/** Puts one account into a new, open folder at its place (after its old folder if it was in one). */
export function newFolderWith(layout: RailLayout, ids: string[], accountId: string, newFolderId: string): RailLayout {
  const base = withAccounts(layout, ids);
  const folder: RailFolderEntry = { kind: 'folder', id: newFolderId, name: '', color: nextColor(base), open: true, accounts: [accountId] };
  const host = folderOf(base, accountId);
  if (!host) {
    const at = indexOf(base, { kind: 'account', id: accountId });
    if (at < 0) return layout;
    const next = base.slice();
    next.splice(at, 1, folder);
    return next;
  }
  const next = detach(base, accountId);
  next.splice(indexOf(next, { kind: 'folder', id: host.id }) + 1, 0, folder);
  return tidy(next);
}

/** Takes an account out of its folder and puts it right after the folder. */
export function takeOutOfFolder(layout: RailLayout, ids: string[], accountId: string): RailLayout {
  const base = withAccounts(layout, ids);
  const host = folderOf(base, accountId);
  if (!host) return layout;
  return applyDrop(base, ids, { kind: 'account', id: accountId }, { at: 'after', item: { kind: 'folder', id: host.id } }, '');
}

/** Dissolves a folder: its accounts take its place, in order. */
export function ungroup(layout: RailLayout, folderId: string): RailLayout {
  if (!layout.some((e) => e.kind === 'folder' && e.id === folderId)) return layout;
  return layout.flatMap((e): RailEntry[] =>
    e.kind === 'folder' && e.id === folderId ? e.accounts.map((id): RailAccount => ({ kind: 'account', id })) : [e]);
}

export function updateFolder(layout: RailLayout, folderId: string, patch: Partial<Pick<RailFolder, 'name' | 'color' | 'open'>>): RailLayout {
  const clean = { ...patch };
  if (clean.name !== undefined) clean.name = clean.name.slice(0, MAX_NAME);
  return replaceFolder(layout, folderId, (f) => ({ ...f, ...clean }));
}

/** Keyboard move by one place among its neighbours (inside its folder, or among top-level items). */
export function nudge(layout: RailLayout, ids: string[], item: RailItem, delta: -1 | 1): RailLayout {
  const shown = visibleRail(layout, ids);
  const swap = <T,>(list: T[], i: number): T[] | null => {
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return null;
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };
  const host = item.kind === 'account' ? folderOf(shown, item.id) : undefined;
  if (host) {
    const accounts = swap(host.accounts, host.accounts.indexOf(item.id));
    if (!accounts) return layout;
    const neighbour = accounts[host.accounts.indexOf(item.id)];
    // Reorder the stored list so hidden accounts keep their places.
    const drop: RailDrop = { at: delta < 0 ? 'before' : 'after', item: { kind: 'account', id: neighbour } };
    return applyDrop(layout, ids, item, drop, '');
  }
  const at = indexOf(shown, item);
  const neighbour = shown[at + delta];
  if (at < 0 || !neighbour) return layout;
  return applyDrop(layout, ids, item, { at: delta < 0 ? 'before' : 'after', item: { kind: neighbour.kind, id: neighbour.id } }, '');
}

/** An agent page in the rail: its rail id ('page:<id>') and the account id or folder name it belongs with. */
export interface RailPage {
  railId: string;
  group: string;
}

/**
 * Puts the agent's pages into the folders they name. A page goes there when it first shows up, and again only
 * when the agent names another group: after that the owner may drag it anywhere. `hints` remembers the group
 * each page was last put by; a group that names nothing here yet is tried again on the next call.
 */
export function placePages(layout: RailLayout, pages: readonly RailPage[], hints: Readonly<Record<string, string>>): { layout: RailLayout; hints: Record<string, string> } {
  let next = layout;
  let nextHints: Record<string, string> = { ...hints };
  let changed = false;
  for (const page of pages) {
    const group = page.group.trim();
    if (!group || nextHints[page.railId] === group) continue;
    const others = detach(next, page.railId);
    const lower = group.toLowerCase();
    const folder = others.find((e): e is RailFolderEntry => e.kind === 'folder'
      && (e.accounts.includes(group) || e.id === group || e.name.trim().toLowerCase() === lower));
    const loose = folder ? -1 : others.findIndex((e) => e.kind === 'account' && e.id === group);
    if (!folder && loose < 0) continue;
    let placed: RailLayout;
    if (folder) {
      placed = replaceFolder(others, folder.id, (f) => ({ ...f, accounts: [...f.accounts, page.railId] }));
    } else {
      placed = others.slice();
      placed.splice(loose + 1, 0, { kind: 'account', id: page.railId });
    }
    next = tidy(placed);
    nextHints = { ...nextHints, [page.railId]: group };
    changed = true;
  }
  return changed ? { layout: next, hints: nextHints } : { layout, hints: hints as Record<string, string> };
}

/** Drops a removed account from the layout. */
export function forgetAccount(layout: RailLayout, accountId: string): RailLayout {
  return placedIds(layout).includes(accountId) ? tidy(detach(layout, accountId)) : layout;
}

/** The folder's label: its name, or the names of its accounts. */
export function folderLabel(folder: Pick<RailFolder, 'name' | 'accounts'>, nameOf: (id: string) => string): string {
  return folder.name.trim() || folder.accounts.map(nameOf).filter(Boolean).join(', ');
}
