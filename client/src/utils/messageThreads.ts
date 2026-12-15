import type { MessageDto } from '../types/message';

export type MessageThread = {
  root: MessageDto;
  replies: MessageDto[];
};

/**
 * Układa płaską listę wiadomości w wątki na podstawie parentMessageId.
 * Zakłada kolejność z backendu: wiadomość nadrzędna jest zawsze przed odpowiedziami.
 * Odpowiedź na odpowiedź trafia do tego samego wątku, więc jest tylko jeden poziom wcięcia.
 * Odpowiedzi w wątku są od najstarszej, bo backend wstawia je zaraz pod wiadomością nadrzędną.
 */
export function buildMessageThreads(messages: MessageDto[]): MessageThread[] {
  const threads: MessageThread[] = [];
  const threadByMessageId = new Map<string, MessageThread>();

  for (const message of messages) {
    const parentThread = message.parentMessageId
      ? threadByMessageId.get(message.parentMessageId)
      : undefined;

    if (parentThread) {
      parentThread.replies.push(message);
      threadByMessageId.set(message.id, parentThread);
    } else {
      const thread: MessageThread = { root: message, replies: [] };
      threads.push(thread);
      threadByMessageId.set(message.id, thread);
    }
  }

  for (const thread of threads) {
    thread.replies.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  return threads;
}
