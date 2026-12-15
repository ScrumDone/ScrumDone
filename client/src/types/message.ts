import type { PagedResult } from './api';
import type { UserSummary } from './user';

export type ReactionCount = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

export type MessageReactions = {
  reactionCounts: ReactionCount[];
};

export type MessageDto = {
  id: string;
  parentMessageId: string | null;
  isEdited: boolean;
  isDeleted: boolean;
  /** Pusty, gdy isDeleted === true. */
  text: string;
  reactions: MessageReactions;
  authorProfile: UserSummary;
  createdAt: string;
  updatedAt: string;
};

export type MessageCreateDto = {
  text: string;
  /** Id wiadomości, na którą odpowiadamy. Brak = nowy wątek. */
  parentMessageId?: string | null;
};

export type MessageUpdateDto = {
  text: string;
};

export type MessagesQueryParams = {
  page?: number;
  /** 1–100, domyślnie 50. */
  limit?: number;
};

export type PaginatedMessagesResponse = PagedResult<MessageDto>;
