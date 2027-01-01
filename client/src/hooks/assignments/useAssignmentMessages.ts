import { useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  addReaction,
  createMessage,
  createMessageWithFiles,
  deleteMessage,
  getMessages,
  removeReaction,
  updateMessage,
} from '../../api/messages';
import type { ApiError } from '../../api/client';
import type {
  MessageCreateDto,
  MessageDto,
  MessageUpdateDto,
  PaginatedMessagesResponse,
} from '../../types/message';

export const MESSAGES_PAGE_SIZE = 20;

/**
 * Wiadomości zadania: lista z paginacją („Załaduj starsze”) oraz dodawanie, edycja i usuwanie.
 * Kolejność ustala backend: najnowsze wątki na początku, odpowiedzi zaraz pod swoją wiadomością.
 */
export function useAssignmentMessages(assignmentId: string) {
  const queryClient = useQueryClient();
  // Osobny klucz, żeby zmiany samego zadania (['assignment', id]) nie pobierały wiadomości od nowa
  const queryKey = ['assignment-messages', assignmentId];

  const query = useInfiniteQuery<PaginatedMessagesResponse, ApiError>({
    queryKey,
    queryFn: ({ pageParam }) =>
      getMessages(assignmentId, { page: Number(pageParam), limit: MESSAGES_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.page + 1 : undefined),
    enabled: Boolean(assignmentId),
  });

  // Nowa wiadomość innej osoby przesuwa strony, więc ta sama pozycja może przyjść dwa razy
  const messages = useMemo(() => {
    const byId = new Map<string, MessageDto>();
    for (const message of query.data?.pages.flatMap((page) => page.items) ?? []) {
      byId.set(message.id, message);
    }
    return [...byId.values()];
  }, [query.data]);

  // Zwrócona obietnica sprawia, że mutacja trwa (isPending), dopóki lista się nie odświeży
  const refreshMessages = () => queryClient.invalidateQueries({ queryKey });

  const addMessage = useMutation<MessageDto, ApiError, MessageCreateDto & { files?: File[] }>({
    mutationFn: ({ files, ...data }) =>
      files?.length
        ? createMessageWithFiles(assignmentId, data, files)
        : createMessage(assignmentId, data),
    onSuccess: refreshMessages,
  });

  const editMessage = useMutation<MessageDto, ApiError, { id: string; data: MessageUpdateDto }>({
    mutationFn: ({ id, data }) => updateMessage(id, data),
    onSuccess: refreshMessages,
  });

  const removeMessage = useMutation({
    mutationFn: (id: string) => deleteMessage(id),
    onSuccess: refreshMessages,
  });

  const toggleReaction = useMutation({
    mutationFn: async ({ message, emoji }: { message: MessageDto; emoji: string }) => {
      const isMine = message.reactions.reactionCounts.some(
        (reaction) => reaction.emoji === emoji && reaction.reactedByMe,
      );
      await (isMine ? removeReaction(message.id, emoji) : addReaction(message.id, emoji));
    },
    // Także po błędzie: najczęściej znaczy, że liczniki na ekranie były nieaktualne
    onSettled: refreshMessages,
  });

  const loadOlder = () => {
    // Domyślnie fetchNextPage przerywa trwające odświeżanie i lista zostałaby nieaktualna
    if (query.hasNextPage) void query.fetchNextPage({ cancelRefetch: false });
  };

  return {
    messages,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    hasOlder: query.hasNextPage,
    isLoadingOlder: query.isFetchingNextPage,
    loadOlder,
    addMessage,
    editMessage,
    removeMessage,
    toggleReaction,
  };
}
