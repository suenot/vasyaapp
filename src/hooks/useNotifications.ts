/**
 * Hook that shows native OS notifications for incoming Telegram messages.
 *
 * Conditions for showing a notification:
 * - The message is NOT outgoing (i.e. it's from someone else)
 * - The message is NOT from the currently selected/visible chat
 * - The app window is NOT focused
 * - The chat is NOT muted (respects useMuteStore)
 *
 * Uses @tauri-apps/plugin-notification for native notifications.
 */
import { onCleanup, onSettled, type Accessor } from 'solid-js';
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { useTauriEvent } from './useTauriEvent';
import { useMuteStore } from '../store/muteStore';
import { useSettingsStore } from '../store/settingsStore';
import { t, type TranslationKey } from '../i18n';
import { MEDIA_KINDS } from '../utils/chatTime';

// Without the Tauri runtime, fall back to the browser Notification API.
const isNative = '__TAURI_INTERNALS__' in window;

interface NewMessageEvent {
  accountId: string;
  chatId: number;
  id: number;
  text: string | null;
  date: number;
  isOutgoing: boolean;
  fromUserId?: number;
  senderName?: string;
  hasMedia: boolean;
  mediaType?: string;
}

/**
 * @param selectedChatId - The chat ID currently visible to the user (null if none)
 */
export function useNotifications(selectedChatId: Accessor<number | null>) {
  let permissionGranted = false;
  let stopAsking: (() => void) | undefined;
  onCleanup(() => stopAsking?.());
  const mute = useMuteStore.getState;
  const settings = useSettingsStore.getState;

  // Request notification permission on mount
  onSettled(() => {
    (async () => {
      let granted: boolean;
      if (isNative) {
        granted = await isPermissionGranted();
        if (!granted) {
          const permission = await requestPermission();
          granted = permission === 'granted';
        }
      } else if ('Notification' in window) {
        granted = Notification.permission === 'granted';
        if (Notification.permission === 'default') {
          // Browsers show the prompt only inside a user gesture: ask on the first click or key.
          const ask = (e: Event) => {
            // Firefox does not count modifiers, Escape or shortcuts as a user gesture: wait for a real one.
            if (e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Escape' || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) return;
            stopAsking?.();
            Notification.requestPermission()
              .then((p) => { permissionGranted = p === 'granted'; })
              .catch(() => { /* the user can still allow it in the browser */ });
          };
          stopAsking = () => {
            window.removeEventListener('pointerdown', ask, true);
            window.removeEventListener('keydown', ask, true);
            stopAsking = undefined;
          };
          window.addEventListener('pointerdown', ask, true);
          window.addEventListener('keydown', ask, true);
        }
      } else {
        granted = false;
      }
      permissionGranted = granted;
    })().catch((err) => {
      console.warn('[Notifications] Failed to check/request permission:', err);
    });
  });

  const handleNewMessage = async (evt: NewMessageEvent) => {
    // Master switch: notifications disabled in settings
    if (!settings().notificationsEnabled) return;

    // Skip outgoing messages
    if (evt.isOutgoing) return;

    // Skip if the message is from the currently viewed chat
    if (evt.chatId === selectedChatId()) return;

    // Skip if chat is muted
    if (mute().isMuted(evt.chatId)) return;

    // Skip if permission not granted
    if (!permissionGranted) return;

    // Skip if the app window is focused
    try {
      const focused = isNative
        ? await getCurrentWindow().isFocused()
        : document.hasFocus();
      if (focused) return;
    } catch {
      // If we can't determine focus state, still show the notification
    }

    // Build notification content
    const tr = t;
    const title = evt.senderName || tr('notif_new_message');
    let body: string;

    if (!settings().messagePreview) {
      // When message preview is disabled, hide the actual content
      body = tr('notif_new_message');
    } else if (evt.text) {
      // Truncate long messages
      body = evt.text.length > 200 ? evt.text.slice(0, 200) + '...' : evt.text;
    } else if (evt.hasMedia) {
      const kind = MEDIA_KINDS[evt.mediaType || ''];
      body = tr((kind?.key ?? 'media_generic') as TranslationKey);
    } else {
      body = tr('notif_new_message');
    }

    // When notification sound is disabled, send a silent notification
    if (isNative) {
      const silent = !settings().notificationSound;
      // The native command reports clicks (-> opens the chat). It returns
      // false on platforms without click support, so fall back to the plugin.
      const handled = await tauriInvoke<boolean>('show_chat_notification', {
        accountId: evt.accountId,
        chatId: evt.chatId,
        title,
        body,
        silent,
      }).catch(() => false);
      if (!handled) sendNotification({ title, body, silent });
    } else {
      new Notification(title, { body, silent: !settings().notificationSound });
    }
  };

  useTauriEvent<NewMessageEvent>('telegram:new-message', handleNewMessage);
}
