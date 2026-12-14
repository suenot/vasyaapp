import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getTransport, getTransportMode, getServerConfig } from '../transport';

export interface ChatTranslationPreferences { incomingEnabled: boolean; outgoingEnabled: boolean; incomingTarget: string; outgoingTarget: string }
export const DEFAULT_CHAT_TRANSLATION: ChatTranslationPreferences = { incomingEnabled: false, outgoingEnabled: false, incomingTarget: 'en', outgoingTarget: 'zh' };
export type ProviderKind = 'openai' | 'anthropic';
export interface TranslationProfile { id: string; name: string; kind: ProviderKind; base_url: string; model: string; api_key_set: boolean }
/** The active provider in the original single-provider shape, plus every saved profile. */
export interface TranslationSettings { base_url: string; model: string; api_key_set: boolean; kind?: ProviderKind; active?: string; profiles?: TranslationProfile[] }
export interface TranslationSettingsInput { base_url: string; model: string; api_key?: string }
export interface ProfileInput { name: string; kind: ProviderKind; base_url: string; model: string; api_key?: string }
export interface ProviderPreset { id: string; name: string; kind: ProviderKind; base_url: string; model_hint: string }
const MAX_REMEMBERED_ORIGINALS = 3000;
export function originalKey(accountId: string, chatId: number, messageId: number): string { return JSON.stringify([translationBackendKey(), accountId, chatId, messageId]); }
export function translationBackendKey(): string {
  if (getTransportMode() === 'embedded') return 'embedded';
  const raw = getServerConfig()?.baseUrl ?? '';
  let url = raw.replace(/\/+$/, '');
  try { const parsed = new URL(url); parsed.username = ''; parsed.password = ''; parsed.search = ''; parsed.hash = ''; url = parsed.toString().replace(/\/+$/, ''); } catch { /* unconfigured server */ }
  return `remote:${url}`;
}
/** Session-only namespace; never persist tokens or use this fingerprint for authentication. */
export function translationSessionKey(): string {
  const token = getTransportMode() === 'remote' ? getServerConfig()?.token ?? '' : '';
  let a = 2166136261, b = 2246822519;
  for (let i = 0; i < token.length; i++) { a = Math.imul(a ^ token.charCodeAt(i), 16777619); b = Math.imul(b ^ token.charCodeAt(i), 3266489917); }
  return `${translationBackendKey()}:${token.length}:${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}`;
}
export function translationChatKey(accountId: string, chatId: number): string { return JSON.stringify([translationBackendKey(), accountId, chatId]); }
interface TranslationState {
  chats: Record<string, ChatTranslationPreferences>;
  settings: TranslationSettings | null;
  presets: ProviderPreset[];
  /** What I typed before it was translated and sent, by sent message. Stays on this device. */
  originals: Record<string, string>;
  rememberOriginal: (accountId: string, chatId: number, messageId: number, text: string) => void;
  loadPresets: () => Promise<void>;
  saveProfile: (id: string | null, profile: ProfileInput, activate: boolean) => Promise<string | null>;
  deleteProfile: (id: string) => Promise<void>;
  activateProfile: (id: string) => Promise<void>;
  loading: boolean; error: string | null; generation: number;
  setChatPreferences: (accountId: string, chatId: number, patch: Partial<ChatTranslationPreferences>) => void;
  loadSettings: () => Promise<void>;
  saveSettings: (settings: TranslationSettingsInput) => Promise<void>;
}
let settingsRequest = 0;
export const useTranslationStore = create<TranslationState>()(persist((set, get) => ({
  chats: {}, settings: null, presets: [], originals: {}, loading: false, error: null, generation: 0,
  rememberOriginal: (accountId, chatId, messageId, text) => set(state => {
    const next = { ...state.originals, [originalKey(accountId, chatId, messageId)]: text };
    const keys = Object.keys(next);
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_REMEMBERED_ORIGINALS))) delete next[old];
    return { originals: next };
  }),
  loadPresets: async () => {
    try { set({ presets: await getTransport().call<ProviderPreset[]>('get_translation_presets') }); } catch { /* presets are a convenience */ }
  },
  saveProfile: async (id, profile, activate) => {
    const scope = translationSessionKey(); const request = ++settingsRequest; const transport = getTransport();
    set({ loading: true, error: null });
    try {
      let saved = await transport.call<TranslationSettings>('save_translation_profile', { id, profile });
      const before = new Set((get().settings?.profiles ?? []).map(p => p.id));
      const target = id ?? saved.profiles?.find(p => !before.has(p.id))?.id ?? null;
      if (activate && target && saved.active !== target) saved = await transport.call<TranslationSettings>('activate_translation_profile', { id: target });
      if (scope !== translationSessionKey()) throw new Error('Connection changed while saving translation settings.');
      if (request === settingsRequest) set(state => ({ settings: saved, loading: false, generation: state.generation + 1 }));
      return target;
    } catch (error) {
      if (scope === translationSessionKey() && request === settingsRequest) set({ loading: false, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  },
  deleteProfile: async (id) => {
    const scope = translationSessionKey(); const request = ++settingsRequest; const transport = getTransport();
    set({ loading: true, error: null });
    try {
      const saved = await transport.call<TranslationSettings>('delete_translation_profile', { id });
      if (scope === translationSessionKey() && request === settingsRequest) set(state => ({ settings: saved, loading: false, generation: state.generation + 1 }));
    } catch (error) {
      if (scope === translationSessionKey() && request === settingsRequest) set({ loading: false, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  },
  activateProfile: async (id) => {
    const scope = translationSessionKey(); const request = ++settingsRequest; const transport = getTransport();
    set({ loading: true, error: null });
    try {
      const saved = await transport.call<TranslationSettings>('activate_translation_profile', { id });
      if (scope === translationSessionKey() && request === settingsRequest) set(state => ({ settings: saved, loading: false, generation: state.generation + 1 }));
    } catch (error) {
      if (scope === translationSessionKey() && request === settingsRequest) set({ loading: false, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  },
  setChatPreferences: (accountId, chatId, patch) => {
    const key = translationChatKey(accountId, chatId);
    set(state => ({ chats: { ...state.chats, [key]: { ...DEFAULT_CHAT_TRANSLATION, ...state.chats[key], ...patch } } }));
  },
  loadSettings: async () => {
    const scope = translationSessionKey(); const request = ++settingsRequest; const transport = getTransport();
    set({ loading: true, error: null, settings: null });
    try { const settings = await transport.call<TranslationSettings>('get_translation_settings');
      if (scope === translationSessionKey() && request === settingsRequest) set({ settings, loading: false });
    } catch (error) { if (scope === translationSessionKey() && request === settingsRequest) set({ loading: false, error: error instanceof Error ? error.message : String(error) }); }
  },
  saveSettings: async (settings) => {
    const scope = translationSessionKey(); const request = ++settingsRequest; const transport = getTransport();
    set({ loading: true, error: null });
    try {
      await transport.call('set_translation_settings', { settings });
      if (scope === translationSessionKey()) set(state => ({ generation: state.generation + 1 }));
      if (scope !== translationSessionKey()) throw new Error('Connection changed while saving translation settings.');
      const saved = await transport.call<TranslationSettings>('get_translation_settings');
      if (request === settingsRequest && scope === translationSessionKey()) set({ settings: saved, loading: false });
    } catch (error) {
      if (scope === translationSessionKey() && request === settingsRequest) set({ loading: false, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  },
}), { name: 'vasya-chat-translation-v1', partialize: state => ({ chats: state.chats, originals: state.originals }) }));
