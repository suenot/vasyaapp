import { createEffect, createMemo, createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js';
import { t } from '../../i18n';
import { useAccountsStore, type Account } from '../../store/accountsStore';
import { isRunning, usePostStore } from '../../store/postStore';
import { AUTOMATION_NETWORKS, isAutomationKind, type AutomationKind } from '../../transport/automationNetworks';
import { acceptedTypes, audienceOf, AUDIENCE_KEYS, draftProblem, textLength, type Audience } from '../../services/publishing';
import { focusOnMount } from '../../ui/focus';
import { DialogShell, useDialogChrome } from './DialogShell';
import './NewPostDialog.css';

type NetworkAccount = Account & { kind: AutomationKind };

const networkAccounts = (): NetworkAccount[] => useAccountsStore().accounts.filter((account): account is NetworkAccount => isAutomationKind(account.kind));

/** Social networks that have an account here. */
export const automationKinds = (): AutomationKind[] => [...new Set(networkAccounts().map((account) => account.kind))].sort();

/** Accounts of the networks whose service publishes posts. */
export const publishingAccounts = (): NetworkAccount[] => networkAccounts().filter((account) => usePostStore().networks[account.kind]);

const nameOf = (account: NetworkAccount): string => [account.userInfo.first_name, account.userInfo.last_name].filter(Boolean).join(' ') || account.id;

const labelOf = (account: NetworkAccount): string => AUTOMATION_NETWORKS[account.kind].name + ' · ' + nameOf(account);

const PostFile = (props: { file: File; onRemove: () => void }) => {
  const file = props.file;
  const url = URL.createObjectURL(file);
  onCleanup(() => URL.revokeObjectURL(url));
  return (
    <div class="new-post-file">
      <Show when={file.type.startsWith('video/')} fallback={<img src={url} alt={file.name} />}>
        <video src={url} muted playsinline preload="metadata" aria-label={file.name} />
      </Show>
      <button type="button" onClick={() => props.onRemove()} title={t('post_remove_file')} aria-label={t('post_remove_file') + ': ' + file.name}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
};

export const NewPostDialog = (props: { accountId?: string | null; onClose: () => void }) => {
  const store = usePostStore();
  const { edit, publish, adopt, check, dismiss } = usePostStore.getState();
  const [chosen, setChosen] = createSignal<string | null>(null);
  const [confirming, setConfirming] = createSignal(false);
  let picker: HTMLInputElement | undefined;
  useDialogChrome(() => props.onClose());

  // The chosen account, else the open one, else the first that can publish.
  const account = createMemo(() => {
    const list = publishingAccounts();
    return list.find((a) => a.id === chosen()) ?? list.find((a) => a.id === props.accountId) ?? list[0];
  });
  const publishing = createMemo(() => { const a = account(); return a && store.networks[a.kind]; });
  const problem = createMemo(() => { const a = account(); const p = publishing(); return a && p ? draftProblem(a.kind, p, store.draft) : 'empty'; });
  const problemText = () => { const p = problem(); return p && p !== 'empty' ? t(p.key, p.params) : null; };
  const network = () => { const a = account(); return a ? AUTOMATION_NETWORKS[a.kind].name : ''; };
  const postNetwork = () => (store.post ? AUTOMATION_NETWORKS[store.post.kind].name : '');
  const audience = () => { const p = publishing(); return p ? audienceOf(p, store.draft.audience) : 'public'; };

  // A post sent before the app was reloaded is still on its way: show it instead of an empty form.
  createEffect(account, (a) => { if (a) void adopt(a.kind, a.id); });

  const addFiles = (list: FileList | null) => {
    if (list?.length) edit({ files: [...usePostStore.getState().draft.files, ...Array.from(list)] });
    if (picker) picker.value = '';
  };
  const send = () => {
    const a = account();
    setConfirming(false);
    if (a && !problem()) void publish(a.kind, a.id);
  };

  return (
    <DialogShell title={t('new_post')} onClose={props.onClose}>
      <Switch>
        <Match when={store.post}>
          <div class="new-post-result" role="status">
            <Switch>
              <Match when={isRunning(store.post!.status)}>
                <span class="new-post-spinner" aria-hidden="true" />
                <p>{t('post_publishing', { network: postNetwork() })}</p>
              </Match>
              <Match when={store.post!.status === 'published'}><p>{t('post_published', { network: postNetwork() })}</p></Match>
              <Match when={store.post!.status === 'failed'}><p>{t('post_failed', { network: postNetwork() })}</p></Match>
              <Match when={store.post!.status === 'uncertain'}><p>{t('post_uncertain', { network: postNetwork() })}</p></Match>
              <Match when={store.post!.status === 'unknown'}><p>{t('post_unknown')}</p></Match>
            </Switch>
            <Show when={store.post!.error}><p class="new-post-detail">{store.post!.error}</p></Show>
          </div>
          <div class="new-chat-dialog-footer">
            <Switch>
              <Match when={store.post!.status === 'published'}>
                <Show when={store.post!.url}>
                  <a class="new-chat-dialog-btn new-chat-dialog-btn-secondary new-post-link" href={store.post!.url!} target="_blank" rel="noopener noreferrer">{t('post_open')}</a>
                </Show>
                <button class="new-chat-dialog-btn new-chat-dialog-btn-primary" onClick={() => { dismiss(); props.onClose(); }}>{t('done')}</button>
              </Match>
              <Match when={store.post!.status === 'unknown'}>
                <button class="new-chat-dialog-btn new-chat-dialog-btn-primary" onClick={() => void check()}>{t('post_check')}</button>
              </Match>
              <Match when={!isRunning(store.post!.status)}>
                <button class="new-chat-dialog-btn new-chat-dialog-btn-primary" onClick={dismiss}>{t('back')}</button>
              </Match>
            </Switch>
          </div>
        </Match>

        <Match when={confirming() && !problem()}>
          <div class="new-post-result">
            <p>{t('post_confirm', { network: network(), account: account() ? nameOf(account()!) : '' })}</p>
            <Show when={audience() === 'public'}><p class="new-post-detail">{t('post_confirm_public')}</p></Show>
          </div>
          <div class="new-chat-dialog-footer">
            <button class="new-chat-dialog-btn new-chat-dialog-btn-secondary" onClick={() => setConfirming(false)}>{t('back')}</button>
            <button class="new-chat-dialog-btn new-chat-dialog-btn-primary" ref={focusOnMount} onClick={send}>{t('post_publish')}</button>
          </div>
        </Match>

        <Match when={publishing()}>
          <div class="new-chat-dialog-body new-post-form">
            <Show when={publishingAccounts().length > 1}
              fallback={<div class="new-post-account">{account() ? labelOf(account()!) : ''}</div>}>
              <select class="new-post-select" aria-label={t('post_account')} value={account()?.id} onChange={(e) => setChosen(e.currentTarget.value)}>
                <For each={publishingAccounts()} keyed={(a) => a.id}>
                  {(a) => <option value={a().id} selected={a().id === account()?.id}>{labelOf(a())}</option>}
                </For>
              </select>
            </Show>
            <textarea class="new-chat-dialog-textarea new-post-text" ref={focusOnMount} rows={5} dir="auto"
              placeholder={t('post_placeholder')} aria-label={t('post_placeholder')}
              value={store.draft.text} onInput={(e) => edit({ text: e.currentTarget.value })} />
            <Show when={store.draft.files.length > 0}>
              <div class="new-post-files">
                <For each={store.draft.files}>
                  {(file) => <PostFile file={file} onRemove={() => edit({ files: usePostStore.getState().draft.files.filter((other) => other !== file) })} />}
                </For>
              </div>
            </Show>
            <div class="new-post-row">
              <Show when={acceptedTypes(publishing()!)}>
                <button type="button" class="new-chat-dialog-btn new-chat-dialog-btn-secondary" onClick={() => picker?.click()}>{t('attach_photo')}</button>
                <input type="file" hidden multiple accept={acceptedTypes(publishing()!)} ref={(el) => { picker = el; }} onChange={(e) => addFiles(e.currentTarget.files)} />
              </Show>
              <span class="new-post-count">{textLength(store.draft.text)} / {publishing()!.max_text}</span>
            </div>
            <Show when={publishing()!.audiences.length > 1}>
              <label class="new-post-field">
                <span>{t('post_audience')}</span>
                <select class="new-post-select" onChange={(e) => edit({ audience: e.currentTarget.value as Audience })}>
                  <For each={publishing()!.audiences}>
                    {(value) => <option value={value} selected={value === audience()}>{t(AUDIENCE_KEYS[value])}</option>}
                  </For>
                </select>
              </label>
            </Show>
            <Show when={publishing()!.ai_label}>
              <label class="new-post-check">
                <input type="checkbox" checked={store.draft.aiGenerated} onChange={(e) => edit({ aiGenerated: e.currentTarget.checked })} />
                <span>{t('post_ai_label')}</span>
              </label>
            </Show>
          </div>
          <Show when={problemText()}><div class="new-chat-dialog-status new-chat-dialog-status-error" role="alert">{problemText()}</div></Show>
          <div class="new-chat-dialog-footer">
            <button class="new-chat-dialog-btn new-chat-dialog-btn-primary" disabled={!!problem()} onClick={() => setConfirming(true)}>{t('post_publish')}</button>
          </div>
        </Match>
      </Switch>
    </DialogShell>
  );
};
