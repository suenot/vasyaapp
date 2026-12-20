import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import { t } from '../../../i18n';
import {
  activeKeys,
  agentKeys,
  keyAccess,
  toggleAccount,
  TTL_CHOICES,
  ttlParts,
  type AgentKeyInfo,
} from '../../../agent/access';
import { agentApi, agentToken, type AccessLevel, type AgentPolicy, type AgentStatus } from '../../../agent/client';
import { serviceOf } from '../../../services/accountServices';
import { useAccountsStore } from '../../../store/accountsStore';
import { CompactChoice, ToggleRow } from './controls';
import '../TranslationSettings.css';
import './AgentAccessSection.css';

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

const ttlValue = (hours: number | null) => (hours === null ? 'none' : String(hours));

const ttlText = (hours: number | null) => {
  if (hours === null) return t('agents_ttl_none');
  const { unit, n } = ttlParts(hours);
  return t(unit === 'd' ? 'agents_ttl_d' : 'agents_ttl_h', { n: String(n) });
};

/** Settings > AI agents: what Claude Code and Codex may do, and the keys that let them in. Every change applies at once. */
export const AgentAccessSection = () => {
  const accounts = useAccountsStore();
  const [status, setStatus] = createSignal<AgentStatus | null>(null);
  const [policy, setPolicy] = createSignal<AgentPolicy | null>(null);
  const [offline, setOffline] = createSignal(false);
  const [keys, setKeys] = createSignal<AgentKeyInfo[]>([]);
  const [error, setError] = createSignal<string | null>(null);
  const [fresh, setFresh] = createSignal<string | null>(null);
  const [copied, setCopied] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  const accountIds = createMemo(() => accounts.accounts.map((a) => a.id));
  const accountName = (a: (typeof accounts.accounts)[number]) =>
    [a.userInfo?.first_name, a.userInfo?.phone].filter(Boolean).join(' · ') || serviceOf(a);
  const shownKeys = createMemo(() => activeKeys(keys(), Math.floor(Date.now() / 1000)));

  const loadKeys = async () => {
    try {
      setKeys(await agentKeys.list());
    } catch (e) {
      setError(errorText(e));
    }
  };

  const load = async () => {
    if (!agentToken()) return setOffline(true);
    try {
      const s = await agentApi.status();
      setStatus(s);
      setPolicy(s.policy ?? (await agentApi.policy()));
      setOffline(false);
    } catch {
      setOffline(true);
    }
    await loadKeys();
  };
  onSettled(() => void load());

  /** Change one part of the policy and send the whole policy; the agent answers with what it kept. */
  const change = async (patch: Partial<AgentPolicy>) => {
    const current = policy();
    if (!current) return;
    const next = { ...current, ...patch };
    setPolicy(next);
    setError(null);
    try {
      setPolicy(await agentApi.setPolicy(next));
      const s = await agentApi.status().catch(() => null);
      if (s) setStatus(s);
    } catch (e) {
      setPolicy(current);
      setError(t('agents_error', { error: errorText(e) }));
    }
  };

  const revoke = async (id: string) => {
    setError(null);
    try {
      await agentKeys.revoke(id);
      await loadKeys();
    } catch (e) {
      setError(t('agents_error', { error: errorText(e) }));
    }
  };

  const create = async () => {
    const p = policy();
    if (!p || busy()) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const day = new Date().toISOString().slice(0, 10);
      const made = await agentKeys.create('permanent ' + day, p.level, p.accountIds);
      setFresh(made.secret);
      await loadKeys();
    } catch (e) {
      setError(t('agents_error', { error: errorText(e) }));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    const secret = fresh();
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const keyAccessText = (k: AgentKeyInfo) => {
    const a = keyAccess(k.scopes);
    return a === 'custom' ? t('agents_key_custom') : t(a === 'send' ? 'agents_level_send' : 'agents_level_read');
  };
  const keyWhen = (k: AgentKeyInfo) =>
    k.expiresAt === null ? t('agents_key_never') : t('agents_key_expires', { date: new Date(k.expiresAt * 1000).toLocaleString() });

  return (
    <div class="settings-content translation-settings agent-access">
      <h2>{t('agents_title')}</h2>
      <p class="translation-description">{t('agents_intro')}</p>

      <Show when={offline()}>
        <div class="translation-error" role="alert">
          <p>{t('agents_offline')}</p>
          <button type="button" class="translation-button" onClick={() => void load()}>{t('agent_retry')}</button>
        </div>
      </Show>

      <Show when={policy()}>
        {(p) => (
          <>
            <div class="settings-group">
              <h3>{t('agents_group_agents')}</h3>
              <For each={status()?.presets ?? []}>
                {(preset) => (
                  <ToggleRow
                    title={preset.label}
                    description={preset.available ? undefined : t('agents_not_installed')}
                    checked={p().presets[preset.id]}
                    disabled={!preset.available}
                    onChange={(on) => void change({ presets: { ...p().presets, [preset.id]: on } })}
                  />
                )}
              </For>
            </div>

            <div class="settings-group">
              <h3>{t('agents_group_access')}</h3>
              <CompactChoice name="agent-level" value="read" current={p().level} label={t('agents_level_read')} fontSize="14px" onSelect={() => void change({ level: 'read' as AccessLevel })} />
              <CompactChoice name="agent-level" value="send" current={p().level} label={t('agents_level_send')} fontSize="14px" onSelect={() => void change({ level: 'send' as AccessLevel })} />
              <p class="translation-description agent-access-note">{t('agents_never')}</p>
            </div>

            <div class="settings-group">
              <h3>{t('agents_accounts')}</h3>
              <CompactChoice name="agent-accounts" value="all" current={p().accountIds === null ? 'all' : 'some'} label={t('agents_accounts_all')} fontSize="14px" onSelect={() => void change({ accountIds: null })} />
              <CompactChoice name="agent-accounts" value="some" current={p().accountIds === null ? 'all' : 'some'} label={t('agents_accounts_some')} fontSize="14px"
                onSelect={() => void change({ accountIds: accountIds().length > 1 ? accountIds().slice(0, 1) : null })} />
              <Show when={p().accountIds !== null}>
                <div class="agent-access-accounts">
                  <For each={accounts.accounts}>
                    {(a) => (
                      <label class="agent-access-account">
                        <input type="checkbox" checked={(p().accountIds ?? accountIds()).includes(a.id)}
                          onChange={() => void change({ accountIds: toggleAccount(p().accountIds, accountIds(), a.id) })} />
                        <span>{accountName(a)}</span>
                      </label>
                    )}
                  </For>
                </div>
              </Show>
            </div>

            <div class="settings-group">
              <label class="translation-field" for="agent-ttl">
                <span>{t('agents_ttl')}</span>
                <select id="agent-ttl" value={ttlValue(p().ttlHours)} onChange={(e) => void change({ ttlHours: e.currentTarget.value === 'none' ? null : Number(e.currentTarget.value) })}>
                  <For each={[...TTL_CHOICES]}>{(h) => <option value={ttlValue(h)}>{ttlText(h)}</option>}</For>
                </select>
              </label>
            </div>
          </>
        )}
      </Show>

      <div class="settings-group">
        <h3>{t('agents_group_keys')}</h3>
        <Show when={shownKeys().length === 0}>
          <p class="translation-description">{t('agents_keys_none')}</p>
        </Show>
        <For each={shownKeys()}>
          {(k) => (
            <div class="settings-item agent-access-key">
              <div class="settings-item-label">
                <div class="settings-item-title">{k.name}</div>
                <div class="settings-item-description">{keyAccessText(k)} · {keyWhen(k)}</div>
              </div>
              <button type="button" class="translation-button translation-button-subtle" onClick={() => void revoke(k.id)}>{t('agents_revoke')}</button>
            </div>
          )}
        </For>
        <div class="translation-actions">
          <button type="button" class="translation-button" disabled={!policy() || busy()} onClick={() => void create()}>{t('agents_key_create')}</button>
        </div>
        <Show when={fresh()}>
          <div class="agent-access-secret" role="status">
            <p>{t('agents_key_created')}</p>
            <code dir="ltr">{fresh()}</code>
            <div class="translation-actions">
              <button type="button" class="translation-button translation-button-primary" onClick={() => void copy()}>{copied() ? '✓' : t('agents_copy')}</button>
              <button type="button" class="translation-button translation-button-subtle" onClick={() => setFresh(null)}>{t('done')}</button>
            </div>
          </div>
        </Show>
      </div>

      <Show when={error()}><div class="translation-error" role="alert"><p>{error()}</p></div></Show>
    </div>
  );
};
