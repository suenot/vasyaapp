import { createEffect, createSignal, For, Show } from 'solid-js';
import { t } from '../../../i18n';
import { useHotkeysStore } from '../../../store/hotkeysStore';

const CATEGORIES = ['search', 'navigation', 'chat', 'folders', 'messages'] as const;
const CATEGORY_KEYS: Record<string, string> = {
  search: 'hotkey_category_search',
  navigation: 'hotkey_category_navigation',
  chat: 'hotkey_category_chat',
  folders: 'hotkey_category_folders',
  messages: 'hotkey_category_messages',
};

const isMac = typeof navigator !== 'undefined' && navigator.platform.includes('Mac');
const KEY_LABELS: Record<string, string> = {
  Meta: isMac ? '⌘' : 'Win',
  Ctrl: isMac ? '⌃' : 'Ctrl',
  Alt: isMac ? '⌥' : 'Alt',
  Shift: '⇧',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Esc',
  Tab: 'Tab',
  Enter: 'Enter',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Home: 'Home',
  End: 'End',
};
const formatKey = (k: string) => KEY_LABELS[k] || k.toUpperCase();

export const HotkeysSection = () => {
  const hk = useHotkeysStore();
  const [listening, setListening] = createSignal<string | null>(null);

  // While a row listens, the next key combination becomes its binding.
  createEffect(listening, (id) => {
    if (!id) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return;
      const keys: string[] = [];
      if (e.metaKey) keys.push('Meta');
      if (e.ctrlKey) keys.push('Ctrl');
      if (e.altKey) keys.push('Alt');
      if (e.shiftKey) keys.push('Shift');
      keys.push(e.key);
      useHotkeysStore.getState().updateHotkey(id, keys);
      setListening(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div class="settings-content">
      <div class="settings-header-row" style={{ 'display': 'flex', 'justify-content': 'space-between', 'align-items': 'center' }}>
        <h2>{t('hotkeys')}</h2>
        <button class="text-button" onClick={() => useHotkeysStore.getState().resetDefaults()}>{t('reset_defaults')}</button>
      </div>
      <For each={CATEGORIES}>
        {(cat) => {
          const list = () => hk.hotkeys.filter((h) => h.category === cat);
          return (
            <Show when={list().length > 0}>
              <div class="settings-group">
                <h3>{t(CATEGORY_KEYS[cat] as any)}</h3>
                <For each={list()}>
                  {(hotkey) => (
                    <div
                      class={`settings-item ${hotkey.readonly ? '' : 'clickable'} ${listening() === hotkey.id ? 'active-listening' : ''}`}
                      onClick={() => {
                        if (!hotkey.readonly) setListening(listening() === hotkey.id ? null : hotkey.id);
                      }}
                    >
                      <div class="settings-item-label">
                        <div class="settings-item-title">{t(hotkey.label as any)}</div>
                        <div class="settings-item-description">{t(hotkey.description as any)}</div>
                      </div>
                      <div class="settings-item-value hotkey-badge">
                        <Show when={listening() !== hotkey.id} fallback={<span class="listening-text">{t('press_keys')}</span>}>
                          <For each={hotkey.keys}>
                            {(k, i) => (
                              <span>
                                {i() > 0 && ' + '}
                                <kbd>{formatKey(k)}</kbd>
                              </span>
                            )}
                          </For>
                          <Show when={hotkey.readonly}>
                            <span class="hotkey-readonly-badge" style={{ 'margin-left': '8px', 'font-size': '11px', 'opacity': '0.5' }}>
                              {t('hotkey_readonly' as any)}
                            </span>
                          </Show>
                        </Show>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          );
        }}
      </For>
    </div>
  );
};
