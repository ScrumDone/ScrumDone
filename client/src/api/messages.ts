import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPostForm } from './client';
import type {
  MessageCreateDto,
  MessageDto,
  MessagesQueryParams,
  MessageUpdateDto,
  PaginatedMessagesResponse,
} from '../types/message';

export function getMessages(assignmentId: string, params?: MessagesQueryParams) {
  return apiGet<PaginatedMessagesResponse>(`/api/assignments/${assignmentId}/messages`, params);
}

export function createMessage(assignmentId: string, data: MessageCreateDto) {
  return apiPost<MessageDto, MessageCreateDto>(`/api/assignments/${assignmentId}/messages`, data);
}

export function createMessageWithFiles(
  assignmentId: string,
  data: MessageCreateDto,
  files: File[],
) {
  const formData = new FormData();
  formData.append('Text', data.text);
  if (data.parentMessageId) formData.append('ParentMessageId', data.parentMessageId);
  for (const file of files) {
    formData.append('Files', file);
  }
  return apiPostForm<MessageDto>(`/api/assignments/${assignmentId}/messages`, formData);
}

export function updateMessage(id: string, data: MessageUpdateDto) {
  return apiPatch<MessageDto, MessageUpdateDto>(`/api/messages/${id}`, data);
}

export function deleteMessage(id: string) {
  return apiDelete(`/api/messages/${id}`);
}

export function addReaction(messageId: string, emoji: string) {
  return apiPost<MessageDto, { emoji: string }>(`/api/messages/${messageId}/reactions`, { emoji });
}

export function removeReaction(messageId: string, emoji: string) {
  return apiDelete(`/api/messages/${messageId}/reactions?emoji=${encodeURIComponent(emoji)}`);
}

/**
 * Błąd walidacji treści wiadomości (400 z createMessage / updateMessage) po polsku.
 * Zwraca null, gdy błąd nie dotyczy pola Text, np. 404 albo brak sieci.
 */
export function getMessageTextError(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;

  const message = (error.errors?.['Text'] ?? error.errors?.['text'])?.[0];
  if (!message) return null;

  if (/must not be empty/i.test(message)) return 'Wiadomość nie może być pusta.';
  if (/1000 characters or fewer/i.test(message)) return 'Wiadomość może mieć najwyżej 1000 znaków.';

  return message;
}
