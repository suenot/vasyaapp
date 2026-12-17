import { invoke } from '../transport';

export function useTauriCommand<T, P = void>(command: string) {
  return async (params?: P): Promise<T> => {
    try {
      return await invoke<T>(command, params as Record<string, unknown>);
    } catch (error) {
      console.error(`[Tauri] Command ${command} error:`, error);
      throw error;
    }
  };
}
