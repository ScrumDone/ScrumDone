import { useMemo } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getFiles } from '../../api/files';
import { fetchAllPages, MAX_PAGE_SIZE } from '../../api/pagination';
import type { ApiError } from '../../api/client';
import type { FileDto, FilesQueryParams, PaginatedFilesResponse } from '../../types/file';

export const FILES_QUERY_KEY = ['files'] as const;

type FilesListParams = Omit<FilesQueryParams, 'page' | 'limit'>;

/** Lista plików z doładowywaniem kolejnych stron („Załaduj więcej”). */
function useFilesList(params: FilesListParams, enabled: boolean) {
  const projectKey = params.projectIds?.join(',') ?? '';

  const query = useInfiniteQuery<PaginatedFilesResponse, ApiError>({
    queryKey: [...FILES_QUERY_KEY, 'list', projectKey, params],
    queryFn: ({ pageParam }) =>
      getFiles({ ...params, page: Number(pageParam), limit: MAX_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.page + 1 : undefined),
    // Zmiana filtra nie miga pustą listą, ale plików innego projektu nie pokazujemy nawet na chwilę.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === projectKey ? previous : undefined,
    enabled,
  });

  // Plik dodany w międzyczasie przesuwa strony, więc ta sama pozycja może przyjść dwa razy.
  const items = useMemo(() => {
    const byId = new Map<string, FileDto>();
    for (const file of query.data?.pages.flatMap((page) => page.items) ?? []) {
      byId.set(file.id, file);
    }
    return [...byId.values()];
  }, [query.data]);

  return {
    items,
    totalCount: query.data?.pages.at(-1)?.totalCount ?? 0,
    isLoading: query.isLoading,
    // Błąd odświeżania albo kolejnej strony pokazuje toast – lista zostaje na ekranie.
    isError: query.isLoadingError,
    error: query.error,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (query.hasNextPage) void query.fetchNextPage({ cancelRefetch: false });
    },
  };
}

/** Repozytorium projektu: domyślnie bez plików zadań. */
export function useProjectFiles(
  projectId: string,
  { includeTaskFiles = false, labelId = null }: { includeTaskFiles?: boolean; labelId?: string | null } = {},
) {
  return useFilesList(
    {
      projectIds: projectId ? [projectId] : [],
      ...(includeTaskFiles ? {} : { unassigned: true }),
      ...(labelId ? { labelIds: [labelId] } : {}),
    },
    Boolean(projectId),
  );
}

/** Widok ogólny: domyślnie tylko pliki ogólne, na życzenie także pliki projektów i zadań. */
export function useLibraryFiles({
  includeAttached = false,
  labelId = null,
}: { includeAttached?: boolean; labelId?: string | null } = {}) {
  return useFilesList(
    {
      standalone: includeAttached ? 'all' : true,
      ...(labelId ? { labelIds: [labelId] } : {}),
    },
    true,
  );
}

export function useAssignmentFiles(assignmentId: string) {
  return useQuery<FileDto[], ApiError>({
    queryKey: [...FILES_QUERY_KEY, 'assignment', assignmentId],
    queryFn: () =>
      fetchAllPages((page) =>
        getFiles({ assignmentIds: [assignmentId], page, limit: MAX_PAGE_SIZE }),
      ),
    enabled: Boolean(assignmentId),
  });
}

/** Załączniki wszystkich wczytanych wiadomości: jedno zapytanie na 100 wiadomości (limit API), nie na każdą. */
export function useMessageFiles(messageIds: string[]) {
  return useQuery<FileDto[], ApiError>({
    queryKey: [...FILES_QUERY_KEY, 'messages', messageIds],
    queryFn: async () => {
      const chunks: string[][] = [];
      for (let start = 0; start < messageIds.length; start += MAX_PAGE_SIZE) {
        chunks.push(messageIds.slice(start, start + MAX_PAGE_SIZE));
      }
      const results = await Promise.all(
        chunks.map((ids) =>
          fetchAllPages((page) => getFiles({ messageIds: ids, page, limit: MAX_PAGE_SIZE })),
        ),
      );
      return results.flat();
    },
    // Doczytanie starszych wiadomości nie chowa załączników, które już widać.
    placeholderData: keepPreviousData,
    enabled: messageIds.length > 0,
  });
}
