import type { MessageBase } from '../store/messagesStore';

/** Own, already delivered text messages (a sent file cannot be edited), oldest first. */
export function editableMessages(messages: MessageBase[]): MessageBase[] {
  return messages.filter((m) => m.is_outgoing && !m._optimistic && m._status !== 'failed' && m.id > 0 && !!m.text?.trim() && !(m.media && m.media.length > 0));
}

/**
 * Arrow-key walk over own messages, like Telegram / Claude Code: Up goes to the previous (older)
 * message, Down to the next (newer) one. Returns the message id to edit, 'exit' after the newest
 * message on Down, or null when there is nothing to do.
 */
export function stepEditTarget(messages: MessageBase[], currentId: number | null, direction: 'up' | 'down'): number | 'exit' | null {
  const list = editableMessages(messages);
  if (list.length === 0) return null;
  const index = currentId == null ? -1 : list.findIndex((m) => m.id === currentId);
  if (direction === 'up') {
    if (index === -1) return list[list.length - 1].id;
    return list[Math.max(0, index - 1)].id;
  }
  if (currentId == null) return null;
  if (index === -1 || index === list.length - 1) return 'exit';
  return list[index + 1].id;
}
