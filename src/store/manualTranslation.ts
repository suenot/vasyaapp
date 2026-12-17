// Translations of single messages that I asked for from the message menu. Kept for this session only.
import { create } from './create';
import { getTransport } from '../transport';
import { translationSessionKey } from './translationStore';

export interface ManualTranslation {
  target: string;
  status: 'loading' | 'done' | 'error';
  text?: string;
  error?: string;
}

export const manualKey = (accountId: string, chatId: number, messageId: number): string =>
  JSON.stringify([translationSessionKey(), accountId, chatId, messageId]);

interface ManualState {
  items: Record<string, ManualTranslation>;
  translate: (accountId: string, chatId: number, messageId: number, text: string, target: string) => Promise<void>;
  clear: (accountId: string, chatId: number, messageId: number) => void;
}

export const useManualTranslationStore = create<ManualState>()((set, get) => ({
  items: {},
  translate: async (accountId, chatId, messageId, text, target) => {
    const key = manualKey(accountId, chatId, messageId);
    const put = (item: ManualTranslation) => set((state) => ({ items: { ...state.items, [key]: item } }));
    put({ target, status: 'loading' });
    try {
      const response = await getTransport().call<{ text: string }>('translate_text', { text, targetLanguage: target });
      // A newer request for the same message, or a clear, wins over this answer.
      const now = get().items[key];
      if (!now || now.target !== target || now.status !== 'loading') return;
      if (!response.text?.trim()) throw new Error('Translation returned empty text.');
      put({ target, status: 'done', text: response.text });
    } catch (error) {
      const now = get().items[key];
      if (!now || now.target !== target) return;
      put({ target, status: 'error', error: error instanceof Error ? error.message : String(error) });
    }
  },
  clear: (accountId, chatId, messageId) => {
    const key = manualKey(accountId, chatId, messageId);
    set((state) => {
      const { [key]: _gone, ...rest } = state.items;
      return { items: rest };
    });
  },
}));
